//! Provider rotation and pushes against a local fake of each service's API.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use dotsafe_core::share::Status;
use dotsafe_core::{
    Binding, Connection, Environment, FolderStore, KdfParams, Project, ProviderLink, Record, Secret, Share, ShareBucket,
    ShareEnv, ShareMode, ShareToken, Target, VersionState, Vault,
};
use dotsafe_integrations::approvals::{self, Decision};
use dotsafe_integrations::{Client, check_settings, rotate, service, shares};
use serde_json::{Value, json};
use uuid::Uuid;

// Cheap Argon2 settings so tests run fast. Never use these for real vaults.
const FAST: KdfParams = KdfParams { m_cost_kib: 64, t_cost: 1, p_cost: 1 };

/// A request the fake received.
#[derive(Debug, Clone)]
struct Seen {
    method: String,
    path: String,
    auth: String,
    /// Anthropic's key header.
    api_key: String,
    /// AWS JSON APIs' action header.
    amz_target: String,
    body: Value,
}

/// Answers by method and path; records every request.
struct Fake {
    url: String,
    seen: Arc<Mutex<Vec<Seen>>>,
}

impl Fake {
    fn start(answer: impl Fn(&str, &str, &str) -> (u16, Value) + Send + 'static) -> Fake {
        Fake::start_raw(move |method, path, auth, _| {
            let (status, body) = answer(method, path, auth);
            (status, body.to_string())
        })
    }

    /// Like `start`, but sees the request body and answers with raw text
    /// (AWS speaks form bodies and XML).
    fn start_raw(answer: impl Fn(&str, &str, &str, &str) -> (u16, String) + Send + 'static) -> Fake {
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let url = format!("http://{}", server.server_addr().to_ip().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = seen.clone();
        std::thread::spawn(move || {
            for mut request in server.incoming_requests() {
                let mut body = String::new();
                request.as_reader().read_to_string(&mut body).unwrap();
                let auth = request
                    .headers()
                    .iter()
                    .find(|h| h.field.equiv("Authorization"))
                    .map(|h| h.value.to_string())
                    .unwrap_or_default();
                let api_key = request
                    .headers()
                    .iter()
                    .find(|h| h.field.equiv("x-api-key"))
                    .map(|h| h.value.to_string())
                    .unwrap_or_default();
                let amz_target = request
                    .headers()
                    .iter()
                    .find(|h| h.field.equiv("X-Amz-Target"))
                    .map(|h| h.value.to_string())
                    .unwrap_or_default();
                let method = request.method().to_string();
                let path = request.url().to_string();
                let (status, reply) = answer(&method, &path, &auth, &body);
                log.lock().unwrap().push(Seen {
                    method,
                    path,
                    auth,
                    api_key,
                    amz_target,
                    body: serde_json::from_str(&body).unwrap_or(Value::String(body.clone())),
                });
                let response = tiny_http::Response::from_string(reply).with_status_code(status);
                let _ = request.respond(response);
            }
        });
        Fake { url, seen }
    }

    fn seen(&self) -> Vec<Seen> {
        self.seen.lock().unwrap().clone()
    }
}

struct Setup {
    _dir: tempfile::TempDir,
    vault: Vault,
    device: Uuid,
    secret: Uuid,
    vercel: Uuid,
}

/// A vault with a secret issued by `service`, its first key id known, and a
/// Vercel target.
fn setup(service: &str, connection_settings: &[(&str, &str)], link_settings: &[(&str, &str)]) -> Setup {
    let dir = tempfile::tempdir().unwrap();
    let vault = Vault::create(FolderStore::new(dir.path()), "pw", FAST).unwrap();
    let device = Uuid::new_v4();
    let map = |pairs: &[(&str, &str)]| -> BTreeMap<String, String> {
        pairs.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
    };
    let connect = |service: &str, token: &str, settings| {
        let credential = Secret::new(format!("{service} admin"), token, vault.stamp(device));
        vault.put(Record::Secret(credential.clone())).unwrap();
        let c = Connection::new(service, &format!("Acme {service}"), Some(credential.id), settings, vault.stamp(device));
        vault.put(Record::Connection(c.clone())).unwrap();
        c.id
    };
    let provider = connect(service, "admin-token", map(connection_settings));
    let vercel = connect("vercel", "vercel-token", map(&[("team_id", "team_1")]));

    let secret = Secret::new("API_KEY", "old-key", vault.stamp(device));
    vault.put(Record::Secret(secret.clone())).unwrap();
    let mut binding = Binding::new(secret.id, vault.stamp(device));
    binding.provider = Some(ProviderLink { connection: provider, settings: map(link_settings) });
    binding.keys.insert(secret.current().unwrap().0, "old-key-id".into());
    binding.targets.insert(
        Uuid::new_v4(),
        Target {
            connection: vercel,
            name: "API_KEY".into(),
            settings: map(&[("project", "web app"), ("environments", "production")]),
            pushed: None,
            deleted: false,
            changed: vault.stamp(device),
        },
    );
    vault.put(Record::Binding(binding)).unwrap();
    Setup { _dir: dir, vault, device, secret: secret.id, vercel }
}

fn secret(vault: &Vault, id: Uuid) -> Secret {
    match vault.get(id).unwrap() {
        Some(Record::Secret(s)) => s,
        other => panic!("{other:?}"),
    }
}

fn binding(vault: &Vault, id: Uuid) -> Binding {
    match vault.get(Binding::id_for(id)).unwrap() {
        Some(Record::Binding(b)) => b,
        other => panic!("{other:?}"),
    }
}

fn states(s: &Secret) -> Vec<(String, VersionState)> {
    s.versions().into_iter().map(|(_, v)| (v.value.clone().unwrap_or_default(), v.state)).collect()
}

/// OpenAI and Vercel, both answering yes.
fn openai_fake(models_status: u16) -> Fake {
    Fake::start(move |method, path, _| match (method, path) {
        ("POST", "/organization/projects/proj_1/service_accounts") => {
            (200, json!({ "id": "svc_new", "api_key": { "id": "key_x", "value": "sk-new" } }))
        }
        ("GET", "/models") => (models_status, json!({ "error": { "message": "Incorrect API key" } })),
        ("DELETE", p) if p.starts_with("/organization/projects/proj_1/service_accounts/") => (200, json!({})),
        ("POST", p) if p.starts_with("/v10/projects/") => (200, json!({ "created": {} })),
        _ => (404, json!({ "error": { "message": "no such route" } })),
    })
}

#[test]
fn openai_rotation_issues_verifies_promotes_and_pushes() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let fake = openai_fake(200);
    let client = Client::with_base_for_tests(&fake.url);

    let out = rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).unwrap();
    assert!(out.promoted && out.staged.is_none() && !out.revoked_old);
    assert_eq!(out.pushes.len(), 1);
    assert!(out.pushes[0].error.is_none(), "{:?}", out.pushes[0].error);

    let stored = secret(&s.vault, s.secret);
    assert_eq!(states(&stored), [("sk-new".into(), VersionState::Current), ("old-key".into(), VersionState::Previous)]);
    let b = binding(&s.vault, s.secret);
    assert_eq!(b.keys[&stored.current().unwrap().0], "svc_new");
    let pushed = b.targets().next().unwrap().1.pushed.clone().expect("push recorded");
    assert_eq!(pushed.sha256, dotsafe_core::crypto::fingerprint("sk-new"));

    let seen = fake.seen();
    let create = &seen[0];
    assert_eq!((create.method.as_str(), create.auth.as_str()), ("POST", "Bearer admin-token"));
    assert!(create.body["name"].as_str().unwrap().starts_with("dotsafe API_KEY"));
    assert_eq!(seen[1].auth, "Bearer sk-new", "verified with the new key");
    // Settings are path segments, so a space (or a slash) can't change the path.
    let push = seen.iter().find(|r| r.path.starts_with("/v10/")).unwrap();
    assert_eq!(push.path, "/v10/projects/web%20app/env?upsert=true&teamId=team_1");
    assert_eq!(push.auth, "Bearer vercel-token");
    assert_eq!(push.body, json!({ "key": "API_KEY", "value": "sk-new", "type": "encrypted", "target": ["production"] }));

    // Each step is in the audit log, as format v4 days.
    let events = dotsafe_core::audit::recent(&s.vault, 10).unwrap();
    let logged: Vec<String> = events.iter().rev().map(|e| format!("{:?} {}", e.action, e.summary)).collect();
    assert_eq!(logged, ["Rotate API_KEY: new key from Acme openai", "Push API_KEY: pushed to Acme vercel as API_KEY"]);
    let day = s.vault.list().unwrap().into_iter().find(|r| matches!(r, Record::Audit(_))).unwrap();
    let path = s._dir.path().join("records").join(format!("{}.json", day.id()));
    let file: Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    assert_eq!(file["version"], 4);

    // Retiring revokes the old service account, then marks it retired.
    assert_eq!(rotate::retire(&s.vault, &client, s.device, s.secret, false, false).unwrap(), 1);
    let revoke = fake.seen().into_iter().find(|r| r.method == "DELETE").unwrap();
    assert_eq!(revoke.path, "/organization/projects/proj_1/service_accounts/old-key-id");
    assert_eq!(states(&secret(&s.vault, s.secret))[1].1, VersionState::Retired);
    let latest = &dotsafe_core::audit::recent(&s.vault, 1).unwrap()[0];
    assert_eq!(latest.summary, "API_KEY: revoked the old key at Acme openai");
}

#[test]
fn a_key_that_fails_its_check_is_saved_but_left_staged() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let fake = openai_fake(401);
    let client = Client::with_base_for_tests(&fake.url);

    let out = rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).unwrap();
    assert!(!out.promoted);
    assert!(out.staged.as_deref().unwrap().contains("Incorrect API key"), "{:?}", out.staged);
    let stored = secret(&s.vault, s.secret);
    assert_eq!(stored.current_value(), Some("old-key"), "nothing changed for the apps");
    let (pending, v) = stored.pending().unwrap();
    assert_eq!(v.value.as_deref(), Some("sk-new"), "the new key isn't lost");
    assert_eq!(binding(&s.vault, s.secret).keys[&pending], "svc_new");
    assert!(fake.seen().iter().all(|r| !r.path.starts_with("/v10/")), "nothing was pushed");

    // A second rotation waits until the staged value is dealt with.
    assert!(rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).is_err());
}

#[test]
fn leaked_keys_are_revoked_straight_away() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let fake = openai_fake(200);
    let client = Client::with_base_for_tests(&fake.url);
    let out = rotate::rotate(&s.vault, &client, s.device, s.secret, None, true, None).unwrap();
    assert!(out.revoked_old);
    assert!(fake.seen().iter().any(|r| r.method == "DELETE" && r.path.ends_with("/old-key-id")));
    assert_eq!(states(&secret(&s.vault, s.secret))[1].1, VersionState::Retired);
}

/// The key ids revoked at the fake OpenAI, in order.
fn revoked(fake: &Fake) -> Vec<String> {
    let deletes = fake.seen().into_iter().filter(|r| r.method == "DELETE");
    deletes.map(|r| r.path.rsplit('/').next().unwrap().to_string()).collect()
}

/// OpenAI issuing `sk-1`, `sk-2`… with ids `svc_1`, `svc_2`…
fn counting_openai() -> Fake {
    let made = Mutex::new(0);
    Fake::start(move |method, path, _| match (method, path) {
        ("POST", "/organization/projects/proj_1/service_accounts") => {
            let mut n = made.lock().unwrap();
            *n += 1;
            (200, json!({ "id": format!("svc_{n}"), "api_key": { "id": "key_x", "value": format!("sk-{n}") } }))
        }
        _ => (200, json!({})),
    })
}

#[test]
fn rotating_twice_still_revokes_both_old_keys() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let fake = counting_openai();
    let client = Client::with_base_for_tests(&fake.url);
    for _ in 0..2 {
        rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).unwrap();
    }
    assert!(revoked(&fake).is_empty());
    assert_eq!(rotate::retire(&s.vault, &client, s.device, s.secret, false, false).unwrap(), 2);
    let mut ids = revoked(&fake);
    ids.sort();
    assert_eq!(ids, ["old-key-id", "svc_1"]);
}

#[test]
fn a_key_that_cant_be_revoked_stays_previous_and_the_rest_are_retired() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let fake = Fake::start(|method, path, _| match (method, path) {
        ("POST", "/organization/projects/proj_1/service_accounts") => {
            (200, json!({ "id": "svc_new", "api_key": { "id": "key_x", "value": "sk-new" } }))
        }
        ("DELETE", p) if p.ends_with("/svc_middle") => (500, json!({ "error": { "message": "try later" } })),
        _ => (200, json!({})),
    });
    let client = Client::with_base_for_tests(&fake.url);
    let mut stored = secret(&s.vault, s.secret);
    let middle = stored.rotate("sk-middle", None, s.vault.stamp(s.device)).unwrap();
    s.vault.put(Record::Secret(stored)).unwrap();
    let mut b = binding(&s.vault, s.secret);
    b.keys.insert(middle, "svc_middle".into());
    s.vault.put(Record::Binding(b)).unwrap();
    rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).unwrap();

    assert!(rotate::retire(&s.vault, &client, s.device, s.secret, false, false).is_err());
    let after = states(&secret(&s.vault, s.secret));
    assert!(after.contains(&("sk-middle".into(), VersionState::Previous)), "{after:?}");
    assert!(after.contains(&("old-key".into(), VersionState::Retired)), "{after:?}");
}

#[test]
fn a_leak_revokes_only_the_leaked_key() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let fake = counting_openai();
    let client = Client::with_base_for_tests(&fake.url);
    rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).unwrap();
    rotate::rotate(&s.vault, &client, s.device, s.secret, None, true, None).unwrap();
    assert_eq!(revoked(&fake), ["svc_1"]);
    let stored = secret(&s.vault, s.secret);
    assert!(states(&stored).contains(&("old-key".into(), VersionState::Previous)), "still to be revoked");
}

#[test]
fn rolled_back_and_restored_keys_are_revoked_by_the_right_id() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let fake = counting_openai();
    let client = Client::with_base_for_tests(&fake.url);
    let rotate_once = || rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).unwrap();
    let retire = || rotate::retire(&s.vault, &client, s.device, s.secret, false, false).unwrap();
    let old = secret(&s.vault, s.secret).current().unwrap().0;

    // Rolled back: the new key still works at OpenAI, so retiring revokes it.
    rotate_once();
    let mut stored = secret(&s.vault, s.secret);
    stored.roll_back(s.vault.stamp(s.device)).unwrap();
    s.vault.put(Record::Secret(stored)).unwrap();
    retire();
    assert_eq!(revoked(&fake), ["svc_1"]);

    // Restored: a new version of the same key, whose id is found by its value.
    rotate_once();
    let mut stored = secret(&s.vault, s.secret);
    stored.restore(old, s.vault.stamp(s.device)).unwrap();
    s.vault.put(Record::Secret(stored)).unwrap();
    retire();
    assert_eq!(revoked(&fake), ["svc_1", "svc_2"], "never the live key");
    rotate_once();
    retire();
    assert_eq!(revoked(&fake), ["svc_1", "svc_2", "old-key-id"]);
}

#[test]
fn cloudflare_rolls_go_live_at_once_because_the_old_token_is_dead() {
    let s = setup("cloudflare_token", &[], &[("token_id", "tok_1")]);
    let fake = Fake::start(|method, path, _| match (method, path) {
        ("PUT", "/user/tokens/tok_1/value") => (200, json!({ "success": true, "result": "cf-new" })),
        // Even if the check fails, the new token is the only one left.
        ("GET", "/user/tokens/verify") => (200, json!({ "success": true, "result": { "status": "disabled" } })),
        ("POST", _) => (200, json!({})),
        _ => (404, json!({ "success": false, "errors": [{ "message": "no route" }] })),
    });
    let client = Client::with_base_for_tests(&fake.url);

    let out = rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).unwrap();
    assert!(out.staged.as_deref().unwrap().contains("disabled"));
    assert!(out.promoted && out.revoked_old);
    let stored = secret(&s.vault, s.secret);
    assert_eq!(states(&stored), [("cf-new".into(), VersionState::Current), ("old-key".into(), VersionState::Retired)]);
    assert!(fake.seen().iter().all(|r| r.method != "DELETE"), "rolling already ended the old token");
}

#[test]
fn push_failures_are_reported_per_target() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    // A second target, on a Worker, that refuses.
    let mut b = binding(&s.vault, s.secret);
    let credential = Secret::new("cf", "cf-token", s.vault.stamp(s.device));
    s.vault.put(Record::Secret(credential.clone())).unwrap();
    let settings = BTreeMap::from([("account_id".to_string(), "acc_1".to_string())]);
    let workers = Connection::new("cloudflare_workers", "Workers", Some(credential.id), settings, s.vault.stamp(s.device));
    s.vault.put(Record::Connection(workers.clone())).unwrap();
    b.targets.insert(
        Uuid::new_v4(),
        Target {
            connection: workers.id,
            name: "API_KEY".into(),
            settings: BTreeMap::from([("script".to_string(), "api".to_string())]),
            pushed: None,
            deleted: false,
            changed: s.vault.stamp(s.device),
        },
    );
    s.vault.put(Record::Binding(b)).unwrap();
    let fake = Fake::start(|method, path, _| match (method, path) {
        ("POST", _) => (200, json!({})),
        ("PUT", "/accounts/acc_1/workers/scripts/api/secrets") => {
            (403, json!({ "success": false, "errors": [{ "message": "Authentication error" }] }))
        }
        _ => (404, json!({})),
    });

    let results = rotate::push(&s.vault, &Client::with_base_for_tests(&fake.url), s.device, s.secret).unwrap();
    let mut outcomes: Vec<_> = results.iter().map(|r| r.error.clone()).collect();
    outcomes.sort();
    assert_eq!(outcomes, [None, Some("Cloudflare said no (403): Authentication error".into())]);
    let b = binding(&s.vault, s.secret);
    let pushed: Vec<bool> = b.targets().map(|(_, t)| t.pushed.is_some()).collect();
    assert_eq!(pushed.iter().filter(|p| **p).count(), 1, "only the successful push is recorded");
    let worker_call = fake.seen().into_iter().find(|r| r.method == "PUT").unwrap();
    assert_eq!(worker_call.body, json!({ "name": "API_KEY", "text": "old-key", "type": "secret_text" }));
    let _ = s.vercel;
}

#[test]
fn settings_are_checked_against_each_service() {
    let openai = service("openai").unwrap();
    let ok = BTreeMap::from([("project_id".to_string(), "proj_1".to_string())]);
    assert!(check_settings(openai.connection_fields, &ok).is_ok());
    assert!(check_settings(openai.connection_fields, &BTreeMap::new()).is_err(), "project_id is required");
    let extra = BTreeMap::from([("project_id".to_string(), "p".to_string()), ("evil".to_string(), "x".to_string())]);
    assert!(check_settings(openai.connection_fields, &extra).is_err());
    assert!(service("nope").is_err());
}

#[test]
fn anthropic_keys_are_pasted_checked_and_switched_off_by_hint() {
    let s = setup("anthropic", &[], &[]);
    let fake = Fake::start(|method, path, _| match (method, path) {
        ("GET", "/models") => (200, json!({ "data": [] })),
        ("GET", p) if p.starts_with("/organizations/api_keys?") => (
            200,
            json!({
                "data": [
                    { "id": "apikey_old", "status": "active", "partial_key_hint": "old...-key" },
                    { "id": "apikey_new", "status": "active", "partial_key_hint": "sk-ant-api03-NEW...WXYZ" },
                    { "id": "apikey_gone", "status": "inactive", "partial_key_hint": "sk-ant-api03-NEW...WXYZ" },
                ],
                "has_more": false,
                "last_id": "apikey_new",
            }),
        ),
        ("POST", p) if p.starts_with("/organizations/api_keys/") => (200, json!({ "status": "inactive" })),
        ("POST", p) if p.starts_with("/v10/") => (200, json!({})),
        _ => (404, json!({ "error": { "message": "no route" } })),
    });
    let client = Client::with_base_for_tests(&fake.url);

    // Without a pasted key there's nothing to rotate with.
    assert!(rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).is_err());
    let out = rotate::rotate(&s.vault, &client, s.device, s.secret, Some(" sk-ant-api03-NEW-pasted-WXYZ "), false, None).unwrap();
    assert!(out.promoted && !out.revoked_old);
    let stored = secret(&s.vault, s.secret);
    assert_eq!(stored.current_value(), Some("sk-ant-api03-NEW-pasted-WXYZ"), "trimmed");
    assert_eq!(binding(&s.vault, s.secret).keys[&stored.current().unwrap().0], "apikey_new", "found by its hint");
    let check = fake.seen().into_iter().find(|r| r.path == "/models").unwrap();
    assert_eq!(check.api_key, "sk-ant-api03-NEW-pasted-WXYZ", "checked with the new key");

    // The old key's id is known (from setup), so revoking switches it off.
    rotate::retire(&s.vault, &client, s.device, s.secret, false, false).unwrap();
    let off = fake.seen().into_iter().find(|r| r.method == "POST" && r.path.starts_with("/organizations/")).unwrap();
    assert_eq!(off.path, "/organizations/api_keys/old-key-id");
    assert_eq!((off.api_key.as_str(), off.body.clone()), ("admin-token", json!({ "status": "inactive" })));
}

#[test]
fn stripe_keys_are_checked_with_themselves_and_revoked_by_hand() {
    let s = setup("stripe", &[], &[]);
    let fake = Fake::start(|method, path, auth| match (method, path) {
        ("GET", "/balance") if auth == "Bearer sk_live_new" => (200, json!({ "object": "balance" })),
        ("GET", "/balance") => (401, json!({ "error": { "message": "Invalid API Key provided" } })),
        ("POST", _) => (200, json!({})),
        _ => (404, json!({})),
    });
    let client = Client::with_base_for_tests(&fake.url);

    let bad = rotate::rotate(&s.vault, &client, s.device, s.secret, Some("sk_live_typo"), false, None).unwrap();
    assert!(!bad.promoted && bad.staged.unwrap().contains("Invalid API Key"));
    let cancelled = {
        let mut stored = secret(&s.vault, s.secret);
        stored.cancel(s.vault.stamp(s.device)).unwrap();
        stored
    };
    s.vault.put(Record::Secret(cancelled)).unwrap();

    // Even a leak can't be revoked through Stripe's API: that's left to you.
    let out = rotate::rotate(&s.vault, &client, s.device, s.secret, Some("sk_live_new"), true, None).unwrap();
    assert!(out.promoted && !out.revoked_old);
    let refused = rotate::retire(&s.vault, &client, s.device, s.secret, false, false).unwrap_err();
    assert!(refused.to_string().contains("only be revoked in its dashboard"), "{refused}");
    assert_eq!(rotate::retire(&s.vault, &client, s.device, s.secret, true, false).unwrap(), 1);
    assert!(fake.seen().iter().all(|r| r.method != "DELETE"));

    // A Stripe connection needs no token at all.
    let tokenless = Connection::new("stripe", "Stripe", None, BTreeMap::new(), s.vault.stamp(s.device));
    s.vault.put(Record::Connection(tokenless.clone())).unwrap();
    assert_eq!(rotate::connection(&s.vault, tokenless.id).unwrap().1.as_str(), "");
}

#[test]
fn aws_keys_are_created_signed_verified_and_deleted() {
    let s = setup("aws_iam", &[("access_key_id", "AKIAADMIN")], &[("user_name", "ci-bot")]);
    // The secret that holds AWS_ACCESS_KEY_ID.
    let id_secret = Secret::new("AWS_ACCESS_KEY_ID", "AKIAOLD", s.vault.stamp(s.device));
    s.vault.put(Record::Secret(id_secret.clone())).unwrap();
    let mut b = binding(&s.vault, s.secret);
    b.provider.as_mut().unwrap().settings.insert("access_key_id_secret".into(), id_secret.id.to_string());
    b.updated = s.vault.stamp(s.device);
    s.vault.put(Record::Binding(b)).unwrap();

    let sts_calls = Arc::new(Mutex::new(0));
    let calls = sts_calls.clone();
    let fake = Fake::start_raw(move |method, _, auth, body| {
        assert_eq!(method, "POST");
        if auth.starts_with("Bearer ") {
            return (200, "{}".into()); // the Vercel push
        }
        assert!(auth.starts_with("AWS4-HMAC-SHA256 Credential="), "signed: {auth}");
        let xml = |inner: &str| format!("<Response>{inner}</Response>");
        if body.contains("Action=CreateAccessKey") {
            assert!(auth.contains("Credential=AKIAADMIN/") && auth.contains("/us-east-1/iam/aws4_request"));
            assert!(body.contains("UserName=ci-bot"));
            (200, xml("<AccessKey><AccessKeyId>AKIANEW</AccessKeyId><SecretAccessKey>new/secret+key</SecretAccessKey></AccessKey>"))
        } else if body.contains("Action=GetCallerIdentity") {
            assert!(auth.contains("Credential=AKIANEW/") && auth.contains("/sts/aws4_request"), "checked as the new key");
            let mut n = calls.lock().unwrap();
            *n += 1;
            // Not known everywhere at first.
            if *n == 1 {
                (403, "<ErrorResponse><Error><Code>InvalidClientTokenId</Code><Message>not yet</Message></Error></ErrorResponse>".into())
            } else {
                (200, xml("<Arn>arn:aws:iam::1:user/ci-bot</Arn>"))
            }
        } else if body.contains("Action=DeleteAccessKey") {
            assert!(body.contains("AccessKeyId=old-key-id") && body.contains("UserName=ci-bot"));
            (200, xml(""))
        } else {
            (400, "<ErrorResponse><Error><Code>Unknown</Code><Message>?</Message></Error></ErrorResponse>".into())
        }
    });
    let client = Client::with_base_for_tests(&fake.url);

    let out = rotate::rotate(&s.vault, &client, s.device, s.secret, None, false, None).unwrap();
    assert!(out.promoted && out.staged.is_none(), "{:?}", out.staged);
    assert_eq!(*sts_calls.lock().unwrap(), 2, "retried while the key propagated");
    assert_eq!(secret(&s.vault, s.secret).current_value(), Some("new/secret+key"));
    assert_eq!(secret(&s.vault, id_secret.id).current_value(), Some("AKIANEW"), "the key ID moved too");

    rotate::retire(&s.vault, &client, s.device, s.secret, false, false).unwrap();
    assert!(fake.seen().iter().any(|r| r.body.as_str().is_some_and(|b| b.contains("Action=DeleteAccessKey"))));
    let ids = secret(&s.vault, id_secret.id);
    assert!(ids.versions().iter().all(|(_, v)| v.state != VersionState::Previous), "the old ID is retired with it");
}

/// Pushes `value` to one target of `service` through the fake.
fn push_to(
    fake: &Fake,
    service: &str,
    token: &str,
    connection_settings: &[(&str, &str)],
    target_settings: &[(&str, &str)],
) -> dotsafe_integrations::Result<()> {
    let dir = tempfile::tempdir().unwrap();
    let vault = Vault::create(FolderStore::new(dir.path()), "pw", FAST).unwrap();
    let stamp = vault.stamp(Uuid::new_v4());
    let map = |pairs: &[(&str, &str)]| -> BTreeMap<String, String> {
        pairs.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
    };
    let connection = Connection::new(service, "Acme", None, map(connection_settings), stamp);
    let target = Target { connection: connection.id, name: "API_KEY".into(), settings: map(target_settings), pushed: None, deleted: false, changed: stamp };
    Client::with_base_for_tests(&fake.url).push(&connection, token, &target, "sk-new")
}

#[test]
fn netlify_sets_each_context_and_creates_missing_variables_as_secrets() {
    // An existing variable: one PATCH per context.
    let fake = Fake::start(|method, _, _| match method {
        "PATCH" => (201, json!({})),
        _ => (500, json!({})),
    });
    push_to(&fake, "netlify", "nf-token", &[("account_id", "acme")], &[("site_id", "site 1"), ("contexts", "production, dev")]).unwrap();
    let seen = fake.seen();
    assert_eq!(seen.len(), 2);
    assert_eq!(seen[0].path, "/accounts/acme/env/API_KEY?site_id=site+1");
    assert_eq!(seen[0].auth, "Bearer nf-token");
    assert_eq!(seen[0].body, json!({ "context": "production", "value": "sk-new" }));
    assert_eq!(seen[1].body, json!({ "context": "dev", "value": "sk-new" }));

    // A missing one: created once, secret, with the default contexts.
    let fake = Fake::start(|method, _, _| match method {
        "PATCH" => (404, json!({ "message": "Not Found" })),
        "POST" => (201, json!([])),
        _ => (500, json!({})),
    });
    push_to(&fake, "netlify", "nf-token", &[("account_id", "acme")], &[("site_id", "s1")]).unwrap();
    let create = fake.seen().into_iter().find(|r| r.method == "POST").unwrap();
    assert_eq!(create.path, "/accounts/acme/env?site_id=s1");
    let var = &create.body[0];
    assert_eq!(var["key"], "API_KEY");
    assert_eq!(var["is_secret"], true);
    let contexts: Vec<&str> = var["values"].as_array().unwrap().iter().map(|v| v["context"].as_str().unwrap()).collect();
    assert_eq!(contexts, ["production", "deploy-preview", "branch-deploy"]);

    let bad = push_to(&fake, "netlify", "t", &[("account_id", "acme")], &[("site_id", "s1"), ("contexts", "staging")]);
    assert!(bad.unwrap_err().to_string().contains("no \"staging\" deploy context"));
}

#[test]
fn fly_sets_app_secrets_with_either_kind_of_token() {
    let fake = Fake::start(|method, path, _| match (method, path) {
        ("POST", "/v1/apps/my-app/secrets/API_KEY") => (201, json!({ "version": 3 })),
        _ => (404, json!({ "error": "not found" })),
    });
    push_to(&fake, "fly", "FlyV1 fm2_abc", &[], &[("app", "my-app")]).unwrap();
    push_to(&fake, "fly", "old-token", &[], &[("app", "my-app")]).unwrap();
    let seen = fake.seen();
    assert_eq!(seen[0].auth, "FlyV1 fm2_abc", "macaroon tokens go as they are");
    assert_eq!(seen[1].auth, "Bearer old-token");
    assert_eq!(seen[0].body, json!({ "value": "sk-new" }));

    let missing = push_to(&fake, "fly", "t", &[], &[("app", "other")]).unwrap_err();
    assert_eq!(missing.to_string(), "Fly.io said no (404): not found");
}

#[test]
fn aws_parameter_store_puts_signed_secure_strings() {
    let fake = Fake::start_raw(|_, _, auth, body| {
        if body.contains("\"/denied/") {
            return (400, json!({ "__type": "com.amazonaws.ssm#AccessDeniedException", "message": "not allowed" }).to_string());
        }
        assert!(auth.contains("Credential=AKIAPUSH/") && auth.contains("/eu-west-2/ssm/aws4_request"), "{auth}");
        assert!(auth.contains("SignedHeaders=content-type;host;x-amz-date;x-amz-target"), "{auth}");
        (200, json!({ "Version": 2, "Tier": "Standard" }).to_string())
    });
    let conn = [("access_key_id", "AKIAPUSH"), ("region", "eu-west-2")];
    push_to(&fake, "aws_ssm", "aws-secret", &conn, &[("path", "/my-app/prod/"), ("kms_key_id", "alias/app")]).unwrap();
    let put = &fake.seen()[0];
    assert_eq!(put.amz_target, "AmazonSSM.PutParameter");
    assert_eq!(
        put.body,
        json!({ "Name": "/my-app/prod/API_KEY", "Value": "sk-new", "Type": "SecureString", "Overwrite": true, "KeyId": "alias/app" })
    );

    // Without a path, the parameter is the variable's name.
    push_to(&fake, "aws_ssm", "aws-secret", &conn, &[]).unwrap();
    assert_eq!(fake.seen()[1].body["Name"], "API_KEY");

    let denied = push_to(&fake, "aws_ssm", "s", &conn, &[("path", "/denied")]).unwrap_err();
    assert_eq!(denied.to_string(), "AWS said no (400): AccessDeniedException: not allowed");

    // The region becomes part of the host name, so it must look like one.
    for region in ["evil.com/x", "us-east", "us-east-1.attacker.net", ""] {
        let err = push_to(&fake, "aws_ssm", "s", &[("access_key_id", "A"), ("region", region)], &[]).unwrap_err();
        assert!(err.to_string().contains("region") || err.to_string().contains("isn't set"), "{region}: {err}");
    }
    for path in ["no-slash", "/a//b", "/a b"] {
        assert!(push_to(&fake, "aws_ssm", "s", &conn, &[("path", path)]).is_err(), "{path}");
    }
    assert_eq!(fake.seen().len(), 3, "bad settings never reach the network");
}

/// A share bucket in memory that can be made to fail, like an unreachable one.
#[derive(Default)]
struct MemoryBucket {
    objects: Mutex<BTreeMap<String, Vec<u8>>>,
    rules: Mutex<Vec<dotsafe_core::share::ExpiryRule>>,
    down: std::sync::atomic::AtomicBool,
}

impl MemoryBucket {
    fn check(&self) -> dotsafe_core::Result<()> {
        if self.down.load(std::sync::atomic::Ordering::SeqCst) {
            return Err(dotsafe_core::Error::Unreachable("s3://shares".into()));
        }
        Ok(())
    }

    fn set_down(&self, down: bool) {
        self.down.store(down, std::sync::atomic::Ordering::SeqCst);
    }

    fn object(&self, share: &Share) -> Option<Vec<u8>> {
        self.objects.lock().unwrap().get(&share.object_key().unwrap()).cloned()
    }
}

impl ShareBucket for MemoryBucket {
    fn location(&self) -> String {
        "s3://shares".into()
    }
    fn public_url(&self) -> String {
        "https://shares.example.com".into()
    }
    fn put(&self, key: &str, bytes: &[u8]) -> dotsafe_core::Result<()> {
        self.check()?;
        self.objects.lock().unwrap().insert(key.into(), bytes.to_vec());
        Ok(())
    }
    fn delete(&self, key: &str) -> dotsafe_core::Result<()> {
        self.check()?;
        self.objects.lock().unwrap().remove(key);
        Ok(())
    }
    fn set_expiry_rules(&self, rules: &[dotsafe_core::share::ExpiryRule]) -> dotsafe_core::Result<()> {
        self.check()?;
        *self.rules.lock().unwrap() = rules.to_vec();
        Ok(())
    }
    fn presign_put(&self, key: &str, _valid_secs: u64) -> dotsafe_core::Result<String> {
        Ok(format!("https://put.example/{key}"))
    }
    fn presign_delete(&self, key: &str, _valid_secs: u64) -> dotsafe_core::Result<String> {
        Ok(format!("https://delete.example/{key}"))
    }
    fn get(&self, key: &str) -> dotsafe_core::Result<Option<Vec<u8>>> {
        self.check()?;
        Ok(self.objects.lock().unwrap().get(key).cloned())
    }
    fn etag(&self, key: &str) -> dotsafe_core::Result<Option<String>> {
        self.check()?;
        Ok(self.objects.lock().unwrap().get(key).map(|b| dotsafe_core::crypto::sha256_hex(b)))
    }
}

const DAY_MS: u64 = 24 * 60 * 60 * 1000;

fn now_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as u64
}

/// A production environment in `s`'s vault that links the secret.
fn production(s: &Setup) -> Environment {
    let project = Project::new("api", s.vault.stamp(s.device));
    s.vault.put(Record::Project(project.clone())).unwrap();
    let mut env = Environment::new(project.id, "production", s.vault.stamp(s.device));
    env.link("API_KEY", s.secret, s.vault.stamp(s.device));
    env.set("PORT", "8080", s.vault.stamp(s.device));
    s.vault.put(Record::Environment(env.clone())).unwrap();
    env
}

fn share_record(vault: &Vault, id: Uuid) -> Share {
    match vault.get(id).unwrap() {
        Some(Record::Share(s)) => s,
        other => panic!("{other:?}"),
    }
}

/// What a machine with `token` reads from the bucket now.
fn machine_reads(bucket: &MemoryBucket, share: &Share, token: &str) -> BTreeMap<String, String> {
    let token = ShareToken::parse(token).unwrap();
    let bytes = bucket.object(share).expect("a snapshot in the bucket");
    let snapshot = token.open(&bytes, None, now_ms()).unwrap();
    snapshot.environment(None).unwrap().1.clone()
}

#[test]
fn creating_a_share_writes_its_first_snapshot_and_expiry_rule() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let env = production(&s);
    let bucket = MemoryBucket::default();
    let envs = vec![ShareEnv { id: env.id, only: None }];
    let (share, token) = shares::create(&s.vault, &bucket, s.device, "ci", ShareMode::Standing, envs, now_ms() + 30 * DAY_MS, 14).unwrap();

    assert_eq!(machine_reads(&bucket, &share, &token), BTreeMap::from([("API_KEY".into(), "old-key".into()), ("PORT".into(), "8080".into())]));
    let rules = bucket.rules.lock().unwrap().clone();
    assert_eq!((rules.len(), rules[0].share, rules[0].expires), (1, share.id, share.expires));
    let stored = share_record(&s.vault, share.id);
    assert_eq!(stored.status(&s.vault.list().unwrap(), now_ms()).unwrap(), Status::Current);
    let logged = &dotsafe_core::audit::recent(&s.vault, 1).unwrap()[0];
    assert_eq!(logged.summary, "share ci: created for production");

    // A typo in --only is caught, not saved as an empty share.
    let narrow = vec![ShareEnv { id: env.id, only: Some(vec!["PROT".into()]) }];
    let err = shares::create(&s.vault, &bucket, s.device, "typo", ShareMode::Standing, narrow, now_ms() + DAY_MS, 14).unwrap_err();
    assert!(err.to_string().contains("production has no PROT"), "{err}");
    let dup = vec![ShareEnv { id: env.id, only: None }];
    assert!(shares::create(&s.vault, &bucket, s.device, "ci", ShareMode::Standing, dup, now_ms() + DAY_MS, 14).is_err(), "names are unique");
}

#[test]
fn writes_push_shares_that_changed_and_retries_follow_failures() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let env = production(&s);
    let bucket = MemoryBucket::default();
    let envs = vec![ShareEnv { id: env.id, only: None }];
    let (share, token) = shares::create(&s.vault, &bucket, s.device, "ci", ShareMode::Standing, envs, now_ms() + 30 * DAY_MS, 14).unwrap();
    assert!(shares::sync(&s.vault, &bucket, s.device).unwrap().is_empty(), "nothing changed");

    // The bucket is down when the value changes: the share is out of date.
    let mut stored = secret(&s.vault, s.secret);
    stored.rotate("new-key", None, s.vault.stamp(s.device)).unwrap();
    s.vault.put(Record::Secret(stored)).unwrap();
    bucket.set_down(true);
    let results = shares::sync(&s.vault, &bucket, s.device).unwrap();
    assert_eq!(results.len(), 1);
    assert!(results[0].error.as_deref().unwrap().contains("couldn't reach"), "{:?}", results[0].error);
    assert_eq!(share_record(&s.vault, share.id).status(&s.vault.list().unwrap(), now_ms()).unwrap(), Status::OutOfDate);
    assert_eq!(machine_reads(&bucket, &share, &token)["API_KEY"], "old-key");

    // Retiring the old value waits for the share, unless forced.
    let client = Client::with_base_for_tests("http://127.0.0.1:9");
    let err = rotate::retire(&s.vault, &client, s.device, s.secret, true, false).unwrap_err();
    assert!(matches!(err, dotsafe_integrations::Error::SharesBehind(_)), "{err}");
    assert!(err.to_string().contains("share ci holds API_KEY"), "{err}");

    // The next sync catches up, and then retiring is fine.
    bucket.set_down(false);
    let results = shares::sync(&s.vault, &bucket, s.device).unwrap();
    assert_eq!((results.len(), results[0].action, results[0].error.is_none()), (1, shares::Action::Pushed, true));
    assert_eq!(machine_reads(&bucket, &share, &token)["API_KEY"], "new-key");
    assert_eq!(rotate::retire(&s.vault, &client, s.device, s.secret, true, false).unwrap(), 1);
}

#[test]
fn a_day_old_snapshot_is_pushed_again_to_renew_its_lease() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let env = production(&s);
    let bucket = MemoryBucket::default();
    let envs = vec![ShareEnv { id: env.id, only: None }];
    let (share, token) = shares::create(&s.vault, &bucket, s.device, "ci", ShareMode::Standing, envs, now_ms() + 30 * DAY_MS, 14).unwrap();
    let first = ShareToken::parse(&token).unwrap().open(&bucket.object(&share).unwrap(), None, now_ms()).unwrap();

    // A push merges on its time, so a day-old push needs a copy of the vault
    // whose only record of the share is that old.
    let mut old = share_record(&s.vault, share.id);
    old.pushed.as_mut().unwrap().at -= DAY_MS + 1;
    let dir = tempfile::tempdir().unwrap();
    dotsafe_core::backup::copy_to_empty(s.vault.store(), &FolderStore::new(dir.path())).unwrap();
    let path = dir.path().join("records").join(format!("{}.json", share.id));
    std::fs::remove_file(&path).unwrap();
    let copy = Vault::unlock(FolderStore::new(dir.path()), "pw").unwrap();
    copy.put(Record::Share(old)).unwrap();
    let results = shares::sync(&copy, &bucket, s.device).unwrap();
    assert_eq!(results[0].action, shares::Action::Renewed);
    let renewed = ShareToken::parse(&token).unwrap().open(&bucket.object(&share).unwrap(), Some(first.stamp), now_ms()).unwrap();
    assert!(renewed.stamp > first.stamp && renewed.lease_until >= first.lease_until);
}

#[test]
fn rotation_pushes_shares_before_revoking_a_leaked_key() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let env = production(&s);
    let bucket = MemoryBucket::default();
    let envs = vec![ShareEnv { id: env.id, only: None }];
    let (share, token) = shares::create(&s.vault, &bucket, s.device, "ci", ShareMode::Standing, envs, now_ms() + 30 * DAY_MS, 14).unwrap();
    let fake = openai_fake(200);
    let client = Client::with_base_for_tests(&fake.url);

    let out = rotate::rotate(&s.vault, &client, s.device, s.secret, None, true, Some(&bucket)).unwrap();
    assert!(out.revoked_old);
    assert_eq!(out.shares.len(), 1);
    assert!(out.shares[0].error.is_none());
    assert_eq!(machine_reads(&bucket, &share, &token)["API_KEY"], "sk-new");
}

#[test]
fn revoking_deletes_the_snapshot_now_or_on_the_next_sync() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let env = production(&s);
    let bucket = MemoryBucket::default();
    let envs = || vec![ShareEnv { id: env.id, only: None }];
    let (a, _) = shares::create(&s.vault, &bucket, s.device, "a", ShareMode::Standing, envs(), now_ms() + DAY_MS, 14).unwrap();
    let (b, _) = shares::create(&s.vault, &bucket, s.device, "b", ShareMode::Standing, envs(), now_ms() + DAY_MS, 14).unwrap();

    assert_eq!(shares::revoke(&s.vault, Some(&bucket), s.device, a.id).unwrap(), None);
    assert!(bucket.object(&a).is_none());
    let revoked = share_record(&s.vault, a.id);
    assert!(revoked.revoked.is_some() && !revoked.in_bucket());
    assert_eq!(bucket.rules.lock().unwrap().iter().map(|r| r.share).collect::<Vec<_>>(), [b.id]);
    let logged = &dotsafe_core::audit::recent(&s.vault, 1).unwrap()[0];
    assert_eq!(logged.summary, "share a: revoked");

    // Unreachable: revoked in the vault at once, deleted by the next sync.
    bucket.set_down(true);
    let error = shares::revoke(&s.vault, Some(&bucket), s.device, b.id).unwrap();
    assert!(error.unwrap().contains("couldn't reach"));
    assert!(bucket.object(&b).is_some());
    bucket.set_down(false);
    let results = shares::sync(&s.vault, &bucket, s.device).unwrap();
    assert_eq!((results.len(), results[0].action), (1, shares::Action::Deleted));
    assert!(bucket.object(&b).is_none() && bucket.rules.lock().unwrap().is_empty());
    assert!(shares::sync(&s.vault, &bucket, s.device).unwrap().is_empty(), "done once");
}

#[test]
fn expired_shares_are_deleted_on_the_next_sync() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let env = production(&s);
    let bucket = MemoryBucket::default();
    let envs = vec![ShareEnv { id: env.id, only: None }];
    let (share, _) = shares::create(&s.vault, &bucket, s.device, "ci", ShareMode::Standing, envs, now_ms() + 200, 14).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(250));
    let results = shares::sync(&s.vault, &bucket, s.device).unwrap();
    assert_eq!(results[0].action, shares::Action::Deleted);
    assert!(bucket.object(&share).is_none());
}

/// A machine's request, as `dotsafe daemon --share` writes it.
fn ask(variables: &[&str], expires: u64) -> dotsafe_core::share::Request {
    dotsafe_core::share::Request {
        id: Uuid::new_v4(),
        at: now_ms(),
        expires,
        host: "vm-1".into(),
        client: "agent".into(),
        kind: "run".into(),
        command: vec!["./deploy.sh".into()],
        program_path: "/srv/deploy.sh".into(),
        cwd: "/srv".into(),
        environment: "production".into(),
        variables: variables.iter().map(|v| v.to_string()).collect(),
        proxied: Vec::new(),
        files: Vec::new(),
    }
}

#[test]
fn approve_shares_answer_requests_with_values_resolved_now() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let env = production(&s);
    let bucket = MemoryBucket::default();
    let envs = vec![ShareEnv { id: env.id, only: Some(vec!["API_KEY".into()]) }];
    let (share, token) =
        shares::create(&s.vault, &bucket, s.device, "agent", ShareMode::Approve, envs, now_ms() + DAY_MS, 14).unwrap();
    let token = ShareToken::parse(&token).unwrap();

    // The mailbox has names and upload URLs, never values, and no snapshot exists.
    let mailbox = token.open_mailbox(&bucket.object(&share).unwrap(), None, now_ms()).unwrap();
    assert_eq!(mailbox.environments["production"], ["API_KEY"]);
    assert!(mailbox.doorbell.ends_with(&share.doorbell_key().unwrap()));
    assert!(!String::from_utf8_lossy(&bucket.object(&share).unwrap()).contains("old-key"));
    assert!(bucket.objects.lock().unwrap().keys().all(|k| k.starts_with("m/")));

    // The machine asks in slot 1 (PORT isn't in the share), and a stale request sits in slot 3.
    let asked = ask(&["API_KEY", "PORT"], now_ms() + 60_000);
    bucket.put(&share.request_key(1).unwrap(), &token.seal_request(1, &asked).unwrap()).unwrap();
    let stale = ask(&["API_KEY"], now_ms() - 1);
    bucket.put(&share.request_key(3).unwrap(), &token.seal_request(3, &stale).unwrap()).unwrap();

    let shares = approvals::approve_shares(&s.vault.list().unwrap(), now_ms());
    let waiting = approvals::waiting(&s.vault, &bucket, &shares, now_ms()).unwrap();
    assert_eq!(waiting.len(), 1);
    assert_eq!((waiting[0].slot, waiting[0].request.id), (1, asked.id));
    assert!(bucket.get(&share.request_key(3).unwrap()).unwrap().is_none(), "the stale slot is cleared");

    let given = approvals::answer(&s.vault, &bucket, s.device, &waiting[0], Decision::For(3_600_000)).unwrap();
    assert_eq!(given, ["API_KEY"]);
    let answer = token.open_answer(1, asked.id, &bucket.get(&share.answer_key(1).unwrap()).unwrap().unwrap()).unwrap();
    assert!(answer.allowed);
    assert_eq!(answer.reuse_ms, 3_600_000);
    assert_eq!(answer.values, BTreeMap::from([("API_KEY".into(), "old-key".into())]));
    assert!(bucket.get(&share.request_key(1).unwrap()).unwrap().is_none(), "the slot is free again");
    assert!(approvals::answer(&s.vault, &bucket, s.device, &waiting[0], Decision::Once).is_err(), "answered once only");
    let logged = &dotsafe_core::audit::recent(&s.vault, 1).unwrap()[0];
    assert_eq!((logged.actor.as_str(), logged.variables.clone()), ("share:agent", vec!["API_KEY".to_string()]));

    // A denial carries no values.
    let again = ask(&["API_KEY"], now_ms() + 60_000);
    bucket.put(&share.request_key(0).unwrap(), &token.seal_request(0, &again).unwrap()).unwrap();
    let waiting = approvals::waiting(&s.vault, &bucket, &shares, now_ms()).unwrap();
    approvals::answer(&s.vault, &bucket, s.device, &waiting[0], Decision::Deny).unwrap();
    let denied = token.open_answer(0, again.id, &bucket.get(&share.answer_key(0).unwrap()).unwrap().unwrap()).unwrap();
    assert!(!denied.allowed && denied.values.is_empty());

    // Revoking deletes the mailbox, doorbell, requests and answers.
    bucket.put(&share.doorbell_key().unwrap(), b"ring").unwrap();
    assert!(approvals::doorbell(&bucket, &share).unwrap().is_some());
    shares::revoke(&s.vault, Some(&bucket), s.device, share.id).unwrap();
    assert!(bucket.objects.lock().unwrap().is_empty(), "{:?}", bucket.objects.lock().unwrap().keys());
    assert!(approvals::answer(&s.vault, &bucket, s.device, &waiting[0], Decision::Once).is_err(), "revoked");
}

/// A run as `dotsafe run --share` logs it.
fn run_log(command: &str) -> dotsafe_core::share::LogEntry {
    dotsafe_core::share::LogEntry {
        at: now_ms(),
        host: "ci-runner".into(),
        client: "dotsafe run".into(),
        command: command.split(' ').map(str::to_string).collect(),
        environment: "production".into(),
        variables: vec!["API_KEY".into(), "PORT".into()],
        outcome: None,
    }
}

#[test]
fn machines_runs_are_folded_into_the_audit_log() {
    let s = setup("openai", &[("project_id", "proj_1")], &[]);
    let env = production(&s);
    let bucket = MemoryBucket::default();
    let envs = vec![ShareEnv { id: env.id, only: None }];
    let (share, token) =
        shares::create(&s.vault, &bucket, s.device, "ci", ShareMode::Standing, envs, now_ms() + DAY_MS, 14).unwrap();
    let token = ShareToken::parse(&token).unwrap();

    // The snapshot hands the machine an upload URL for each log slot.
    let snapshot = token.open(&bucket.object(&share).unwrap(), None, now_ms()).unwrap();
    assert_eq!(snapshot.logs.len(), usize::from(dotsafe_core::share::LOG_SLOTS));
    assert!(snapshot.logs[2].ends_with(&share.log_key(2).unwrap()));

    // The machine logs a run in slot 2; slot 5 holds garbage.
    bucket.put(&share.log_key(2).unwrap(), &token.seal_log(2, &run_log("./deploy.sh --prod")).unwrap()).unwrap();
    bucket.put(&share.log_key(5).unwrap(), b"not a log").unwrap();
    assert_eq!(shares::collect_logs(&s.vault, &bucket, s.device).unwrap(), 1);
    let logged = &dotsafe_core::audit::recent(&s.vault, 1).unwrap()[0];
    assert_eq!((logged.actor.as_str(), logged.summary.as_str()), ("share:ci", "./deploy.sh --prod"));
    assert_eq!((logged.environment.as_str(), logged.variables.clone()), ("ci/production", vec!["API_KEY".into(), "PORT".into()]));
    assert_eq!(logged.detail.as_deref(), Some("on ci-runner, for dotsafe run"));
    assert!(bucket.get(&share.log_key(2).unwrap()).unwrap().is_none(), "folded entries are deleted");
    assert!(bucket.get(&share.log_key(5).unwrap()).unwrap().is_none(), "so are unreadable ones");
    assert_eq!(shares::collect_logs(&s.vault, &bucket, s.device).unwrap(), 0, "each run is added once");

    // Revoking folds what's left before deleting everything.
    bucket.put(&share.log_key(0).unwrap(), &token.seal_log(0, &run_log("./migrate.sh")).unwrap()).unwrap();
    shares::revoke(&s.vault, Some(&bucket), s.device, share.id).unwrap();
    let recent = dotsafe_core::audit::recent(&s.vault, 5).unwrap();
    assert!(recent.iter().any(|e| e.summary == "./migrate.sh"), "{recent:?}");
    assert!(bucket.objects.lock().unwrap().is_empty(), "{:?}", bucket.objects.lock().unwrap().keys());
}
