-- UniMQ SQLite schema | v1.0 | migration 001: fresh database only
-- Source: UniMQ PRD v1.0 + System Architecture v1.0
-- SQLite only. Execute on a fresh, unlocked local SQLite database.
-- Requires STRICT and built-in JSON functions; use current patched SQLite.
-- Open encrypted SQLite (e.g. SQLite SEE) and set key via trusted native API BEFORE
-- executing this migration in production; stock SQLite does NOT encrypt data.
-- No raw passwords, private keys or passphrases belong in this schema.
-- Run through a trusted migration runner: abort on first error, ROLLBACK on failure.
-- A duplicate installation must fail, not silently skip or modify existing schema.
PRAGMA foreign_keys = ON;
PRAGMA trusted_schema = OFF;
PRAGMA recursive_triggers = ON;
PRAGMA busy_timeout = 5000;
PRAGMA synchronous = FULL;
PRAGMA temp_store = MEMORY;
-- WAL is configured/verified by the host outside this transaction after storage
-- compatibility, encryption, single-owner lock and volume checks.
BEGIN IMMEDIATE;
PRAGMA application_id = 1431194961; -- 0x554e4d51 (UNMQ)

CREATE TABLE schema_migrations (
 version INTEGER PRIMARY KEY CHECK(version>0), name TEXT NOT NULL UNIQUE,
 applied_at_ms INTEGER NOT NULL CHECK(applied_at_ms>=0)
) STRICT;

CREATE TABLE app_settings (
 setting_key TEXT PRIMARY KEY CHECK(length(setting_key) BETWEEN 1 AND 100),
 value_json TEXT NOT NULL CHECK(json_valid(value_json) AND length(CAST(value_json AS BLOB))<=65536),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=0)
) STRICT;
CREATE TABLE feature_gates (
 feature_key TEXT PRIMARY KEY CHECK(feature_key IN ('embedded_broker','queues','rules','scheduler','remote_listener')),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 approval_ref TEXT CHECK(approval_ref IS NULL OR length(approval_ref) BETWEEN 1 AND 128),
 updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=0),
 CHECK(enabled=0 OR approval_ref IS NOT NULL)
) STRICT;
INSERT INTO feature_gates(feature_key,enabled,updated_at_ms) VALUES
 ('embedded_broker',0,0),('queues',0,0),('rules',0,0),('scheduler',0,0),('remote_listener',0,0);

-- F01/F02: stable identity and immutable configuration revisions.
CREATE TABLE broker_profiles (
 profile_id TEXT PRIMARY KEY CHECK(length(profile_id) BETWEEN 1 AND 64),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 256),
 current_revision INTEGER NOT NULL CHECK(current_revision>0),
 lifecycle TEXT NOT NULL DEFAULT 'active' CHECK(lifecycle IN ('active','archived')),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=created_at_ms),
 FOREIGN KEY(profile_id,current_revision) REFERENCES profile_revisions(profile_id,revision)
  DEFERRABLE INITIALLY DEFERRED
) STRICT;

CREATE TABLE profile_secret_refs (
 profile_id TEXT NOT NULL,
 secret_id TEXT NOT NULL CHECK(length(secret_id) BETWEEN 1 AND 64),
 purpose TEXT NOT NULL CHECK(purpose IN ('mqtt_password','client_private_key','key_passphrase','ws_secret')),
 storage_kind TEXT NOT NULL CHECK(storage_kind IN ('os_vault','wrapped_blob','session_only')),
 opaque_handle TEXT CHECK(opaque_handle IS NULL OR length(opaque_handle) BETWEEN 1 AND 512),
 state TEXT NOT NULL DEFAULT 'staged' CHECK(state IN ('staged','active','retiring','retired')),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 PRIMARY KEY(profile_id,secret_id),
 UNIQUE(profile_id,secret_id,purpose),
 UNIQUE(opaque_handle),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE RESTRICT,
 CHECK((storage_kind='session_only' AND opaque_handle IS NULL) OR
       (storage_kind<>'session_only' AND opaque_handle IS NOT NULL))
) STRICT;

-- Canonical X.509 public CA certificate bytes, NOT private key material.
CREATE TABLE ca_certificates (
 profile_id TEXT NOT NULL,
 ca_id TEXT NOT NULL CHECK(length(ca_id) BETWEEN 1 AND 64),
 der_bytes BLOB NOT NULL CHECK(length(der_bytes) BETWEEN 1 AND 1048576),
 sha256 BLOB NOT NULL CHECK(length(sha256)=32),
 subject TEXT NOT NULL CHECK(length(subject)<=8192), issuer TEXT NOT NULL CHECK(length(issuer)<=8192),
 not_before_ms INTEGER NOT NULL, not_after_ms INTEGER NOT NULL CHECK(not_after_ms>not_before_ms),
 imported_at_ms INTEGER NOT NULL CHECK(imported_at_ms>=0),
 PRIMARY KEY(profile_id,ca_id), UNIQUE(profile_id,sha256),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE ca_trust_sets (
 profile_id TEXT NOT NULL, trust_set_id TEXT NOT NULL CHECK(length(trust_set_id) BETWEEN 1 AND 64),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 PRIMARY KEY(profile_id,trust_set_id),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE ca_trust_members (
 profile_id TEXT NOT NULL, trust_set_id TEXT NOT NULL, ca_id TEXT NOT NULL,
 PRIMARY KEY(profile_id,trust_set_id,ca_id),
 FOREIGN KEY(profile_id,trust_set_id) REFERENCES ca_trust_sets(profile_id,trust_set_id) ON DELETE CASCADE,
 FOREIGN KEY(profile_id,ca_id) REFERENCES ca_certificates(profile_id,ca_id) ON DELETE RESTRICT
) STRICT;

CREATE TABLE client_identities (
 profile_id TEXT NOT NULL, identity_id TEXT NOT NULL CHECK(length(identity_id) BETWEEN 1 AND 64),
 key_secret_id TEXT NOT NULL, key_role TEXT GENERATED ALWAYS AS ('client_private_key') STORED,
 passphrase_secret_id TEXT, passphrase_role TEXT GENERATED ALWAYS AS ('key_passphrase') STORED,
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 PRIMARY KEY(profile_id,identity_id),
 FOREIGN KEY(profile_id,key_secret_id,key_role) REFERENCES profile_secret_refs(profile_id,secret_id,purpose) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,passphrase_secret_id,passphrase_role) REFERENCES profile_secret_refs(profile_id,secret_id,purpose) ON DELETE RESTRICT
) STRICT;
CREATE TABLE client_identity_chain (
 profile_id TEXT NOT NULL, identity_id TEXT NOT NULL,
 chain_position INTEGER NOT NULL CHECK(chain_position BETWEEN 0 AND 31),
 der_bytes BLOB NOT NULL CHECK(length(der_bytes) BETWEEN 1 AND 1048576),
 sha256 BLOB NOT NULL CHECK(length(sha256)=32),
 subject TEXT NOT NULL CHECK(length(subject)<=8192), issuer TEXT NOT NULL CHECK(length(issuer)<=8192),
 not_before_ms INTEGER NOT NULL, not_after_ms INTEGER NOT NULL CHECK(not_after_ms>not_before_ms),
 PRIMARY KEY(profile_id,identity_id,chain_position),
 UNIQUE(profile_id,identity_id,sha256),
 FOREIGN KEY(profile_id,identity_id) REFERENCES client_identities(profile_id,identity_id) ON DELETE CASCADE
) STRICT;

CREATE TABLE profile_revisions (
 profile_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
 host TEXT NOT NULL CHECK(length(host) BETWEEN 1 AND 253 AND instr(host,char(0))=0),
 port INTEGER NOT NULL CHECK(port BETWEEN 1 AND 65535),
 transport TEXT NOT NULL CHECK(transport IN ('tcp','tls','ws','wss')),
 mqtt_version TEXT NOT NULL CHECK(mqtt_version IN ('3.1.1','5.0')),
 websocket_path TEXT CHECK(websocket_path IS NULL OR (length(websocket_path) BETWEEN 1 AND 2048 AND substr(websocket_path,1,1)='/' AND instr(websocket_path,'?')=0 AND instr(websocket_path,'#')=0 AND instr(websocket_path,char(0))=0)),
 websocket_secret_id TEXT, ws_role TEXT GENERATED ALWAYS AS ('ws_secret') STORED,
 client_id TEXT NOT NULL CHECK(length(CAST(client_id AS BLOB)) BETWEEN 1 AND 65535 AND instr(client_id,char(0))=0),
 username TEXT CHECK(username IS NULL OR (length(CAST(username AS BLOB))<=65535 AND instr(username,char(0))=0)),
 password_secret_id TEXT, password_role TEXT GENERATED ALWAYS AS ('mqtt_password') STORED,
 trust_mode TEXT NOT NULL CHECK(trust_mode IN ('none','system','custom')),
 trust_set_id TEXT, client_identity_id TEXT,
 min_tls TEXT CHECK(min_tls IN ('1.2','1.3')),
 clean_start INTEGER NOT NULL CHECK(clean_start IN (0,1)),
 session_expiry_s INTEGER CHECK(session_expiry_s BETWEEN 0 AND 4294967295),
 keepalive_s INTEGER NOT NULL CHECK(keepalive_s BETWEEN 0 AND 65535),
 connect_timeout_ms INTEGER NOT NULL CHECK(connect_timeout_ms>0),
 reconnect_enabled INTEGER NOT NULL CHECK(reconnect_enabled IN (0,1)),
 reconnect_base_ms INTEGER NOT NULL CHECK(reconnect_base_ms>0),
 reconnect_max_ms INTEGER NOT NULL CHECK(reconnect_max_ms>=reconnect_base_ms),
 reconnect_attempt_limit INTEGER CHECK(reconnect_attempt_limit IS NULL OR reconnect_attempt_limit>=0),
 receive_maximum INTEGER CHECK(receive_maximum BETWEEN 1 AND 65535),
 max_packet_size INTEGER CHECK(max_packet_size BETWEEN 1 AND 268435460),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 PRIMARY KEY(profile_id,revision),
 UNIQUE(profile_id,revision,transport,mqtt_version),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,trust_set_id) REFERENCES ca_trust_sets(profile_id,trust_set_id) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,client_identity_id) REFERENCES client_identities(profile_id,identity_id) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,password_secret_id,password_role) REFERENCES profile_secret_refs(profile_id,secret_id,purpose) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,websocket_secret_id,ws_role) REFERENCES profile_secret_refs(profile_id,secret_id,purpose) ON DELETE RESTRICT,
 CHECK((transport IN ('ws','wss') AND websocket_path IS NOT NULL) OR (transport IN ('tcp','tls') AND websocket_path IS NULL AND websocket_secret_id IS NULL)),
 CHECK((transport IN ('tls','wss') AND trust_mode IN ('system','custom') AND min_tls IS NOT NULL)
    OR (transport IN ('tcp','ws') AND trust_mode='none' AND trust_set_id IS NULL AND client_identity_id IS NULL AND min_tls IS NULL)),
 CHECK((trust_mode='custom' AND trust_set_id IS NOT NULL) OR (trust_mode<>'custom' AND trust_set_id IS NULL)),
 CHECK(password_secret_id IS NULL OR username IS NOT NULL),
 CHECK((mqtt_version='5.0' AND session_expiry_s IS NOT NULL) OR
       (mqtt_version='3.1.1' AND session_expiry_s IS NULL AND receive_maximum IS NULL AND max_packet_size IS NULL))
) STRICT;

CREATE TRIGGER trg_profile_revision_validate BEFORE INSERT ON profile_revisions BEGIN
 SELECT CASE WHEN NEW.trust_set_id IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM ca_trust_members WHERE profile_id=NEW.profile_id AND trust_set_id=NEW.trust_set_id)
  THEN RAISE(ABORT,'custom trust set requires CA member') END;
 SELECT CASE WHEN NEW.client_identity_id IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM client_identity_chain WHERE profile_id=NEW.profile_id AND identity_id=NEW.client_identity_id AND chain_position=0)
  THEN RAISE(ABORT,'client identity requires leaf certificate') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM profile_secret_refs s WHERE s.profile_id=NEW.profile_id
 AND s.secret_id IN (NEW.password_secret_id,NEW.websocket_secret_id) AND s.state<>'active')
 THEN RAISE(ABORT,'configuration requires active secret reference') END;
 SELECT CASE WHEN NEW.client_identity_id IS NOT NULL AND EXISTS(
 SELECT 1 FROM client_identities i JOIN profile_secret_refs s ON s.profile_id=i.profile_id
 AND (s.secret_id=i.key_secret_id OR s.secret_id=i.passphrase_secret_id)
 WHERE i.profile_id=NEW.profile_id AND i.identity_id=NEW.client_identity_id AND s.state<>'active')
 THEN RAISE(ABORT,'identity requires active secret reference') END;
END;
CREATE TRIGGER trg_profile_cas BEFORE UPDATE ON broker_profiles
WHEN NEW.profile_id<>OLD.profile_id OR NEW.created_at_ms<>OLD.created_at_ms
 OR NEW.current_revision NOT IN (OLD.current_revision,OLD.current_revision+1)
 OR NEW.updated_at_ms<OLD.updated_at_ms
 OR (OLD.lifecycle='archived' AND NEW.lifecycle<>'archived')
BEGIN SELECT RAISE(ABORT,'invalid profile revision/lifecycle'); END;

-- F01/F03: protocol session vs physical connection.
CREATE TABLE mqtt_sessions (
 profile_id TEXT NOT NULL, session_id TEXT NOT NULL CHECK(length(session_id) BETWEEN 1 AND 64),
 origin_revision INTEGER NOT NULL,
 client_id TEXT NOT NULL CHECK(length(CAST(client_id AS BLOB)) BETWEEN 1 AND 65535 AND instr(client_id,char(0))=0),
 protocol TEXT NOT NULL CHECK(protocol IN ('3.1.1','5.0')),
 state TEXT NOT NULL CHECK(state IN ('active','disconnected','expired','invalidated')),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 expires_at_ms INTEGER CHECK(expires_at_ms IS NULL OR expires_at_ms>=created_at_ms),
 PRIMARY KEY(profile_id,session_id),
 UNIQUE(profile_id,session_id,protocol),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE connection_generations (
 profile_id TEXT NOT NULL, generation_id TEXT NOT NULL CHECK(length(generation_id) BETWEEN 1 AND 64),
 revision INTEGER NOT NULL, transport TEXT NOT NULL, mqtt_version TEXT NOT NULL,
 session_id TEXT, started_at_ms INTEGER NOT NULL CHECK(started_at_ms>=0), ended_at_ms INTEGER,
 state TEXT NOT NULL CHECK(state IN ('connecting','connected','disconnecting','closed','failed','canceled')),
 tls_verified INTEGER NOT NULL DEFAULT 0 CHECK(tls_verified IN (0,1)),
 negotiated_tls TEXT CHECK(negotiated_tls IN ('1.2','1.3')),
 connack_accepted INTEGER NOT NULL DEFAULT 0 CHECK(connack_accepted IN (0,1)),
 session_present INTEGER CHECK(session_present IN (0,1)),
 effective_max_qos INTEGER CHECK(effective_max_qos BETWEEN 0 AND 2),
 effective_receive_max INTEGER CHECK(effective_receive_max BETWEEN 1 AND 65535),
 effective_packet_max INTEGER CHECK(effective_packet_max BETWEEN 1 AND 268435460),
 retain_available INTEGER CHECK(retain_available IN (0,1)),
 wildcard_available INTEGER CHECK(wildcard_available IN (0,1)),
 shared_available INTEGER CHECK(shared_available IN (0,1)),
 subid_available INTEGER CHECK(subid_available IN (0,1)),
 reason_code TEXT CHECK(reason_code IS NULL OR length(reason_code)<=100),
 PRIMARY KEY(profile_id,generation_id),
 UNIQUE(profile_id,generation_id,session_id),
 UNIQUE(profile_id,generation_id,revision),
 FOREIGN KEY(profile_id,revision,transport,mqtt_version) REFERENCES profile_revisions(profile_id,revision,transport,mqtt_version) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,session_id,mqtt_version) REFERENCES mqtt_sessions(profile_id,session_id,protocol) ON DELETE RESTRICT,
 CHECK((tls_verified=1 AND transport IN ('tls','wss') AND negotiated_tls IS NOT NULL) OR
       (tls_verified=0 AND negotiated_tls IS NULL)),
 CHECK(connack_accepted=0 OR (session_id IS NOT NULL AND session_present IS NOT NULL AND
       (transport IN ('tcp','ws') OR tls_verified=1))),
 CHECK(state<>'connected' OR connack_accepted=1),
 CHECK((state IN ('closed','failed','canceled') AND ended_at_ms IS NOT NULL AND ended_at_ms>=started_at_ms)
    OR (state IN ('connecting','connected','disconnecting') AND ended_at_ms IS NULL)),
 CHECK(mqtt_version='5.0' OR (effective_receive_max IS NULL AND effective_packet_max IS NULL AND
       shared_available IS NULL AND subid_available IS NULL))
) STRICT;
CREATE UNIQUE INDEX uq_connection_live_profile ON connection_generations(profile_id)
 WHERE state IN ('connecting','connected','disconnecting');
CREATE INDEX ix_connection_revision ON connection_generations(profile_id,revision);
CREATE INDEX ix_connection_session ON connection_generations(profile_id,session_id);

CREATE TABLE subscription_intents (
 profile_id TEXT NOT NULL, subscription_id TEXT NOT NULL CHECK(length(subscription_id) BETWEEN 1 AND 64),
 filter TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(filter AS BLOB)) BETWEEN 1 AND 65535 AND instr(filter,char(0))=0),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0), desired INTEGER NOT NULL DEFAULT 1 CHECK(desired IN (0,1)),
 requested_qos INTEGER NOT NULL CHECK(requested_qos BETWEEN 0 AND 2),
 no_local INTEGER NOT NULL DEFAULT 0 CHECK(no_local IN (0,1)),
 retain_as_published INTEGER NOT NULL DEFAULT 0 CHECK(retain_as_published IN (0,1)),
 retain_handling INTEGER NOT NULL DEFAULT 0 CHECK(retain_handling BETWEEN 0 AND 2),
 subscription_identifier INTEGER CHECK(subscription_identifier BETWEEN 1 AND 268435455),
 updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=0),
 PRIMARY KEY(profile_id,subscription_id), UNIQUE(profile_id,filter),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE subscription_batches (
 profile_id TEXT NOT NULL, batch_id TEXT NOT NULL CHECK(length(batch_id) BETWEEN 1 AND 64),
 generation_id TEXT NOT NULL, session_id TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('subscribe','unsubscribe')),
 packet_id INTEGER CHECK(packet_id BETWEEN 1 AND 65535),
 state TEXT NOT NULL CHECK(state IN ('pending','completed','failed','unknown','canceled')),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 PRIMARY KEY(profile_id,batch_id), UNIQUE(profile_id,batch_id,session_id),
 FOREIGN KEY(profile_id,generation_id,session_id) REFERENCES connection_generations(profile_id,generation_id,session_id) ON DELETE RESTRICT
) STRICT;
CREATE UNIQUE INDEX uq_subscription_packet_pending ON subscription_batches(profile_id,generation_id,packet_id)
 WHERE packet_id IS NOT NULL AND state='pending';
CREATE TABLE subscription_batch_items (
 profile_id TEXT NOT NULL, batch_id TEXT NOT NULL, item_no INTEGER NOT NULL CHECK(item_no>=0),
 subscription_id TEXT NOT NULL, intent_revision INTEGER NOT NULL CHECK(intent_revision>0),
 filter_snapshot TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(filter_snapshot AS BLOB)) BETWEEN 1 AND 65535 AND instr(filter_snapshot,char(0))=0),
 qos_snapshot INTEGER NOT NULL CHECK(qos_snapshot BETWEEN 0 AND 2),
 options_json TEXT NOT NULL CHECK(json_valid(options_json) AND length(CAST(options_json AS BLOB))<=4096),
 state TEXT NOT NULL CHECK(state IN ('pending','accepted','rejected','unknown','canceled')),
 granted_qos INTEGER CHECK(granted_qos BETWEEN 0 AND 2),
 reason_code INTEGER CHECK(reason_code BETWEEN 0 AND 255),
 PRIMARY KEY(profile_id,batch_id,item_no), UNIQUE(profile_id,batch_id,subscription_id),
 FOREIGN KEY(profile_id,batch_id) REFERENCES subscription_batches(profile_id,batch_id) ON DELETE CASCADE,
 FOREIGN KEY(profile_id,subscription_id) REFERENCES subscription_intents(profile_id,subscription_id) ON DELETE RESTRICT,
 CHECK(granted_qos IS NULL OR (state='accepted' AND granted_qos<=qos_snapshot))
) STRICT;
CREATE TABLE subscription_effective (
 profile_id TEXT NOT NULL, session_id TEXT NOT NULL, subscription_id TEXT NOT NULL,
 ack_generation_id TEXT NOT NULL,
 intent_revision INTEGER NOT NULL CHECK(intent_revision>0),
 state TEXT NOT NULL CHECK(state IN ('active','removed','unknown','rejected')),
 granted_qos INTEGER CHECK(granted_qos BETWEEN 0 AND 2),
 updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=0),
 PRIMARY KEY(profile_id,session_id,subscription_id),
 FOREIGN KEY(profile_id,session_id) REFERENCES mqtt_sessions(profile_id,session_id) ON DELETE CASCADE,
 FOREIGN KEY(profile_id,ack_generation_id,session_id) REFERENCES connection_generations(profile_id,generation_id,session_id) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,subscription_id) REFERENCES subscription_intents(profile_id,subscription_id) ON DELETE RESTRICT,
 CHECK((state='active' AND granted_qos IS NOT NULL) OR (state<>'active' AND granted_qos IS NULL))
) STRICT;
CREATE TABLE subscription_presets (
 profile_id TEXT NOT NULL, preset_id TEXT NOT NULL CHECK(length(preset_id) BETWEEN 1 AND 64),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 256),
 PRIMARY KEY(profile_id,preset_id), FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id)
) STRICT;
CREATE TABLE subscription_preset_items (
 profile_id TEXT NOT NULL, preset_id TEXT NOT NULL, filter TEXT NOT NULL COLLATE BINARY
 CHECK(length(CAST(filter AS BLOB)) BETWEEN 1 AND 65535 AND instr(filter,char(0))=0),
 qos INTEGER NOT NULL CHECK(qos BETWEEN 0 AND 2),
 options_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(options_json) AND length(CAST(options_json AS BLOB))<=4096),
 PRIMARY KEY(profile_id,preset_id,filter),
 FOREIGN KEY(profile_id,preset_id) REFERENCES subscription_presets(profile_id,preset_id) ON DELETE CASCADE
) STRICT;

-- F07. Canonical captured publish intent. The external broker is not in the SQL transaction.
CREATE TABLE publish_operations (
 profile_id TEXT NOT NULL, operation_id TEXT NOT NULL CHECK(length(operation_id) BETWEEN 1 AND 64),
 request_id TEXT NOT NULL CHECK(length(request_id) BETWEEN 1 AND 128),
 generation_id TEXT NOT NULL, profile_revision INTEGER NOT NULL,
 topic TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(topic AS BLOB)) BETWEEN 1 AND 65535 AND instr(topic,char(0))=0 AND instr(topic,'+')=0 AND instr(topic,'#')=0),
 payload BLOB NOT NULL, payload_bytes INTEGER GENERATED ALWAYS AS (length(payload)) STORED,
 qos INTEGER NOT NULL CHECK(qos BETWEEN 0 AND 2), retain INTEGER NOT NULL CHECK(retain IN (0,1)),
 properties_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(properties_json) AND json_type(properties_json)='object' AND length(CAST(properties_json AS BLOB))<=65536),
 state TEXT NOT NULL CHECK(state IN ('reserved','submitted','sent','acknowledged','failed','canceled','unknown')),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0), updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=created_at_ms),
 reason_code TEXT CHECK(reason_code IS NULL OR length(reason_code)<=100),
 PRIMARY KEY(profile_id,operation_id), UNIQUE(request_id), UNIQUE(profile_id,generation_id,operation_id),
 FOREIGN KEY(profile_id,generation_id,profile_revision) REFERENCES connection_generations(profile_id,generation_id,revision) ON DELETE RESTRICT,
 CHECK(state<>'acknowledged' OR qos>0), CHECK(state<>'sent' OR qos=0)
) STRICT;
CREATE INDEX ix_publish_history ON publish_operations(profile_id,created_at_ms DESC,operation_id);
CREATE INDEX ix_publish_generation ON publish_operations(profile_id,generation_id,profile_revision);
CREATE TABLE publish_outcomes (
 outcome_seq INTEGER PRIMARY KEY AUTOINCREMENT,
 profile_id TEXT NOT NULL, operation_id TEXT NOT NULL, state TEXT NOT NULL
 CHECK(state IN ('reserved','submitted','sent','acknowledged','failed','canceled','unknown')),
 at_ms INTEGER NOT NULL CHECK(at_ms>=0),
 reason_code TEXT CHECK(reason_code IS NULL OR length(reason_code)<=100),
 FOREIGN KEY(profile_id,operation_id) REFERENCES publish_operations(profile_id,operation_id) ON DELETE CASCADE
) STRICT;
CREATE INDEX ix_publish_outcome_operation ON publish_outcomes(profile_id,operation_id,outcome_seq);

CREATE TABLE publish_templates (
 profile_id TEXT NOT NULL, template_id TEXT NOT NULL CHECK(length(template_id) BETWEEN 1 AND 64),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 256),
 topic TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(topic AS BLOB)) BETWEEN 1 AND 65535 AND instr(topic,char(0))=0 AND instr(topic,'+')=0 AND instr(topic,'#')=0),
 payload BLOB NOT NULL, encoding TEXT NOT NULL CHECK(encoding IN ('raw','utf8','json','hex','base64','xml','yaml','csv')),
 qos INTEGER NOT NULL CHECK(qos BETWEEN 0 AND 2), retain INTEGER NOT NULL CHECK(retain IN (0,1)),
 properties_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(properties_json) AND json_type(properties_json)='object' AND length(CAST(properties_json AS BLOB))<=65536),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(profile_id,template_id), FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id)
) STRICT;

-- F04/F08: projection independent of canonical records and broker inventory.
CREATE TABLE topic_nodes (
 profile_id TEXT NOT NULL, topic_path TEXT NOT NULL COLLATE BINARY
 CHECK(length(CAST(topic_path AS BLOB))<=65535 AND instr(topic_path,char(0))=0 AND instr(topic_path,'+')=0 AND instr(topic_path,'#')=0),
 parent_path TEXT COLLATE BINARY,
 concrete_observed INTEGER NOT NULL DEFAULT 0 CHECK(concrete_observed IN (0,1)),
 observed_count INTEGER NOT NULL DEFAULT 0 CHECK(observed_count>=0),
 last_seen_at_ms INTEGER CHECK(last_seen_at_ms>=0),
 PRIMARY KEY(profile_id,topic_path),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,parent_path) REFERENCES topic_nodes(profile_id,topic_path) ON DELETE RESTRICT,
 CHECK(concrete_observed=0 OR (length(CAST(topic_path AS BLOB))>0 AND last_seen_at_ms IS NOT NULL)),
 CHECK((parent_path IS NULL AND instr(topic_path,'/')=0) OR
       (parent_path IS NOT NULL AND length(CAST(parent_path AS BLOB))<length(CAST(topic_path AS BLOB)) AND
        substr(topic_path,1,length(parent_path)+1)=parent_path||'/' AND
        instr(substr(topic_path,length(parent_path)+2),'/')=0))
) STRICT;
CREATE INDEX ix_topic_parent ON topic_nodes(profile_id,parent_path,topic_path);
CREATE TABLE topic_pins (
 profile_id TEXT NOT NULL, topic_path TEXT NOT NULL COLLATE BINARY
 CHECK(length(CAST(topic_path AS BLOB)) BETWEEN 1 AND 65535 AND instr(topic_path,char(0))=0 AND instr(topic_path,'+')=0 AND instr(topic_path,'#')=0),
 kind TEXT NOT NULL CHECK(kind IN ('favorite','pin')),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 PRIMARY KEY(profile_id,topic_path,kind),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE topic_activity_buckets (
 profile_id TEXT NOT NULL, topic_path TEXT NOT NULL COLLATE BINARY,
 bucket_start_ms INTEGER NOT NULL CHECK(bucket_start_ms>=0), bucket_width_ms INTEGER NOT NULL CHECK(bucket_width_ms>0),
 observed_count INTEGER NOT NULL CHECK(observed_count>=0), observed_bytes INTEGER NOT NULL CHECK(observed_bytes>=0),
 PRIMARY KEY(profile_id,topic_path,bucket_start_ms,bucket_width_ms),
 FOREIGN KEY(profile_id,topic_path) REFERENCES topic_nodes(profile_id,topic_path) ON DELETE CASCADE
) STRICT;

CREATE TABLE message_observations (
 observation_seq INTEGER PRIMARY KEY AUTOINCREMENT,
 message_id TEXT NOT NULL UNIQUE CHECK(length(message_id) BETWEEN 1 AND 64),
 profile_id TEXT NOT NULL, generation_id TEXT NOT NULL, session_id TEXT NOT NULL,
 topic TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(topic AS BLOB)) BETWEEN 1 AND 65535 AND instr(topic,char(0))=0 AND instr(topic,'+')=0 AND instr(topic,'#')=0),
 payload BLOB NOT NULL, payload_bytes INTEGER GENERATED ALWAYS AS (length(payload)) STORED,
 observed_at_ms INTEGER NOT NULL CHECK(observed_at_ms>=0),
 direction TEXT NOT NULL CHECK(direction IN ('inbound','outbound')),
 qos INTEGER NOT NULL CHECK(qos BETWEEN 0 AND 2), retain INTEGER NOT NULL CHECK(retain IN (0,1)),
 dup INTEGER CHECK(dup IN (0,1)),
 protocol_properties_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(protocol_properties_json) AND json_type(protocol_properties_json)='object' AND length(CAST(protocol_properties_json AS BLOB))<=65536),
 publish_operation_id TEXT,
 UNIQUE(profile_id,observation_seq),
 UNIQUE(profile_id,observation_seq,topic,payload_bytes),
 UNIQUE(profile_id,observation_seq,payload_bytes),
 FOREIGN KEY(profile_id,generation_id,session_id) REFERENCES connection_generations(profile_id,generation_id,session_id) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,generation_id,publish_operation_id) REFERENCES publish_operations(profile_id,generation_id,operation_id) ON DELETE RESTRICT,
 CHECK((direction='inbound' AND publish_operation_id IS NULL) OR (direction='outbound' AND publish_operation_id IS NOT NULL AND dup IS NULL))
) STRICT;
CREATE UNIQUE INDEX uq_outbound_observation ON message_observations(profile_id,publish_operation_id) WHERE direction='outbound';
CREATE INDEX ix_message_profile_seq ON message_observations(profile_id,observation_seq DESC);
CREATE INDEX ix_message_topic_seq ON message_observations(profile_id,topic,observation_seq DESC);
CREATE INDEX ix_message_time ON message_observations(profile_id,observed_at_ms DESC,observation_seq DESC);
CREATE INDEX ix_message_direction_qos ON message_observations(profile_id,direction,qos,observation_seq DESC);
CREATE INDEX ix_message_session ON message_observations(profile_id,generation_id,session_id);

-- Proposed configurable starting quotas, not product promises. Counts and bytes both matter.
-- Physical DB/WAL/temp/queue/export/log budgets are additional host obligations.
CREATE TABLE history_global_policy (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 ordinary_max_count INTEGER NOT NULL CHECK(ordinary_max_count>=0),
 ordinary_max_bytes INTEGER NOT NULL CHECK(ordinary_max_bytes>=0),
 pin_max_count INTEGER NOT NULL CHECK(pin_max_count>=0),
 pin_max_bytes INTEGER NOT NULL CHECK(pin_max_bytes>=0),
 max_age_ms INTEGER CHECK(max_age_ms IS NULL OR max_age_ms>=0)
) STRICT;
INSERT INTO history_global_policy VALUES(1,100000,536870912,5000,104857600,604800000);
CREATE TABLE history_profile_policy (
 profile_id TEXT PRIMARY KEY,
 storage_mode TEXT NOT NULL DEFAULT 'persistent' CHECK(storage_mode IN ('persistent','memory_only')),
 max_count INTEGER NOT NULL DEFAULT 100000 CHECK(max_count>=0),
 max_bytes INTEGER NOT NULL DEFAULT 536870912 CHECK(max_bytes>=0),
 per_topic_max_count INTEGER NOT NULL DEFAULT 50 CHECK(per_topic_max_count>=0),
 per_topic_max_bytes INTEGER NOT NULL DEFAULT 67108864 CHECK(per_topic_max_bytes>=0),
 max_age_ms INTEGER CHECK(max_age_ms IS NULL OR max_age_ms>=0),
 pin_max_count INTEGER NOT NULL DEFAULT 5000 CHECK(pin_max_count>=0),
 pin_max_bytes INTEGER NOT NULL DEFAULT 104857600 CHECK(pin_max_bytes>=0),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE CASCADE
) STRICT;
CREATE TABLE history_topic_policy (
 profile_id TEXT NOT NULL, topic TEXT NOT NULL COLLATE BINARY
 CHECK(length(CAST(topic AS BLOB)) BETWEEN 1 AND 65535 AND instr(topic,char(0))=0 AND instr(topic,'+')=0 AND instr(topic,'#')=0),
 max_count INTEGER NOT NULL CHECK(max_count>=0), max_bytes INTEGER NOT NULL CHECK(max_bytes>=0),
 PRIMARY KEY(profile_id,topic), FOREIGN KEY(profile_id) REFERENCES history_profile_policy(profile_id) ON DELETE CASCADE
) STRICT;
CREATE TABLE history_global_usage (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 ordinary_count INTEGER NOT NULL CHECK(ordinary_count>=0), ordinary_bytes INTEGER NOT NULL CHECK(ordinary_bytes>=0),
 pin_count INTEGER NOT NULL CHECK(pin_count>=0), pin_bytes INTEGER NOT NULL CHECK(pin_bytes>=0),
 FOREIGN KEY(singleton) REFERENCES history_global_policy(singleton) ON DELETE RESTRICT
) STRICT;
INSERT INTO history_global_usage VALUES(1,0,0,0,0);
CREATE TABLE history_profile_usage (
 profile_id TEXT PRIMARY KEY, ordinary_count INTEGER NOT NULL DEFAULT 0 CHECK(ordinary_count>=0),
 ordinary_bytes INTEGER NOT NULL DEFAULT 0 CHECK(ordinary_bytes>=0),
 pin_count INTEGER NOT NULL DEFAULT 0 CHECK(pin_count>=0), pin_bytes INTEGER NOT NULL DEFAULT 0 CHECK(pin_bytes>=0),
 FOREIGN KEY(profile_id) REFERENCES history_profile_policy(profile_id) ON DELETE CASCADE
) STRICT;
CREATE TABLE history_topic_usage (
 profile_id TEXT NOT NULL, topic TEXT NOT NULL COLLATE BINARY,
 item_count INTEGER NOT NULL CHECK(item_count>=0), item_bytes INTEGER NOT NULL CHECK(item_bytes>=0),
 PRIMARY KEY(profile_id,topic),
 FOREIGN KEY(profile_id) REFERENCES history_profile_policy(profile_id) ON DELETE CASCADE
) STRICT;
CREATE TRIGGER trg_profile_history_defaults AFTER INSERT ON broker_profiles BEGIN
 INSERT INTO history_profile_policy(profile_id) VALUES(NEW.profile_id);
 INSERT INTO history_profile_usage(profile_id) VALUES(NEW.profile_id);
END;

-- A record can independently be ordinary history, pinned, or both.
-- Writer evicts oldest ordinary memberships BEFORE admission within one transaction.
-- Triggers enforce hard count/byte ceilings, account usage, protect pins.
CREATE TABLE ordinary_history (
 observation_seq INTEGER PRIMARY KEY,
 profile_id TEXT NOT NULL, topic TEXT NOT NULL COLLATE BINARY, payload_bytes INTEGER NOT NULL CHECK(payload_bytes>=0),
 FOREIGN KEY(profile_id,observation_seq,topic,payload_bytes)
  REFERENCES message_observations(profile_id,observation_seq,topic,payload_bytes) ON DELETE RESTRICT
) STRICT;
CREATE INDEX ix_ordinary_profile ON ordinary_history(profile_id,observation_seq);
CREATE INDEX ix_ordinary_topic ON ordinary_history(profile_id,topic,observation_seq);
CREATE TABLE message_pins (
 observation_seq INTEGER PRIMARY KEY, profile_id TEXT NOT NULL, payload_bytes INTEGER NOT NULL CHECK(payload_bytes>=0),
 pinned_at_ms INTEGER NOT NULL CHECK(pinned_at_ms>=0),
 FOREIGN KEY(profile_id,observation_seq,payload_bytes)
  REFERENCES message_observations(profile_id,observation_seq,payload_bytes) ON DELETE RESTRICT
) STRICT;
CREATE INDEX ix_message_pin_profile ON message_pins(profile_id,observation_seq);

CREATE TRIGGER trg_history_admission BEFORE INSERT ON ordinary_history BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM history_profile_policy p JOIN history_profile_usage u USING(profile_id)
  WHERE p.profile_id=NEW.profile_id AND p.storage_mode='persistent'
  AND u.ordinary_count<p.max_count AND NEW.payload_bytes<=p.max_bytes-u.ordinary_bytes)
 THEN RAISE(ABORT,'profile history quota or persistence mode') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM history_global_policy p JOIN history_global_usage u USING(singleton)
  WHERE p.singleton=1 AND u.ordinary_count<p.ordinary_max_count AND NEW.payload_bytes<=p.ordinary_max_bytes-u.ordinary_bytes)
 THEN RAISE(ABORT,'global history quota') END;
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM history_profile_policy p
  LEFT JOIN history_topic_policy t ON t.profile_id=p.profile_id AND t.topic=NEW.topic
  LEFT JOIN history_topic_usage u ON u.profile_id=p.profile_id AND u.topic=NEW.topic
  WHERE p.profile_id=NEW.profile_id AND coalesce(u.item_count,0)<coalesce(t.max_count,p.per_topic_max_count)
   AND NEW.payload_bytes<=coalesce(t.max_bytes,p.per_topic_max_bytes)-coalesce(u.item_bytes,0))
 THEN RAISE(ABORT,'topic history quota') END;
END;
CREATE TRIGGER trg_history_insert AFTER INSERT ON ordinary_history BEGIN
 UPDATE history_global_usage SET ordinary_count=ordinary_count+1,ordinary_bytes=ordinary_bytes+NEW.payload_bytes WHERE singleton=1;
 UPDATE history_profile_usage SET ordinary_count=ordinary_count+1,ordinary_bytes=ordinary_bytes+NEW.payload_bytes WHERE profile_id=NEW.profile_id;
 INSERT INTO history_topic_usage(profile_id,topic,item_count,item_bytes) VALUES(NEW.profile_id,NEW.topic,1,NEW.payload_bytes)
 ON CONFLICT(profile_id,topic) DO UPDATE SET item_count=item_count+1,item_bytes=item_bytes+excluded.item_bytes;
END;
CREATE TRIGGER trg_history_delete AFTER DELETE ON ordinary_history BEGIN
 UPDATE history_global_usage SET ordinary_count=ordinary_count-1,ordinary_bytes=ordinary_bytes-OLD.payload_bytes WHERE singleton=1;
 UPDATE history_profile_usage SET ordinary_count=ordinary_count-1,ordinary_bytes=ordinary_bytes-OLD.payload_bytes WHERE profile_id=OLD.profile_id;
 UPDATE history_topic_usage SET item_count=item_count-1,item_bytes=item_bytes-OLD.payload_bytes WHERE profile_id=OLD.profile_id AND topic=OLD.topic;
 DELETE FROM history_topic_usage WHERE profile_id=OLD.profile_id AND topic=OLD.topic AND item_count=0;
END;
CREATE TRIGGER trg_pin_admission BEFORE INSERT ON message_pins BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM history_profile_policy p JOIN history_profile_usage u USING(profile_id)
  WHERE p.profile_id=NEW.profile_id AND p.storage_mode='persistent'
  AND u.pin_count<p.pin_max_count AND NEW.payload_bytes<=p.pin_max_bytes-u.pin_bytes)
 THEN RAISE(ABORT,'profile pin quota or persistence mode') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM history_global_policy p JOIN history_global_usage u USING(singleton)
  WHERE p.singleton=1 AND u.pin_count<p.pin_max_count AND NEW.payload_bytes<=p.pin_max_bytes-u.pin_bytes)
 THEN RAISE(ABORT,'global pin quota') END;
END;
CREATE TRIGGER trg_pin_insert AFTER INSERT ON message_pins BEGIN
 UPDATE history_global_usage SET pin_count=pin_count+1,pin_bytes=pin_bytes+NEW.payload_bytes WHERE singleton=1;
 UPDATE history_profile_usage SET pin_count=pin_count+1,pin_bytes=pin_bytes+NEW.payload_bytes WHERE profile_id=NEW.profile_id;
END;
CREATE TRIGGER trg_pin_delete AFTER DELETE ON message_pins BEGIN
 UPDATE history_global_usage SET pin_count=pin_count-1,pin_bytes=pin_bytes-OLD.payload_bytes WHERE singleton=1;
 UPDATE history_profile_usage SET pin_count=pin_count-1,pin_bytes=pin_bytes-OLD.payload_bytes WHERE profile_id=OLD.profile_id;
END;
CREATE TABLE history_clear_operations (
 clear_id TEXT PRIMARY KEY CHECK(length(clear_id) BETWEEN 1 AND 64),
 profile_id TEXT NOT NULL, topic TEXT COLLATE BINARY,
 cutoff_seq INTEGER NOT NULL CHECK(cutoff_seq>=0), include_pins INTEGER NOT NULL CHECK(include_pins IN (0,1)),
 state TEXT NOT NULL CHECK(state IN ('pending','running','completed','partial','failed')),
 removed_count INTEGER NOT NULL DEFAULT 0 CHECK(removed_count>=0),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id)
) STRICT;
CREATE TABLE history_gaps (
 gap_id INTEGER PRIMARY KEY AUTOINCREMENT, profile_id TEXT NOT NULL,
 generation_id TEXT, consumer TEXT NOT NULL CHECK(consumer IN ('ingress','history','stream','projection','rule')),
 reason_code TEXT NOT NULL CHECK(length(reason_code) BETWEEN 1 AND 100),
 known_count INTEGER CHECK(known_count>=0), unknown_loss INTEGER NOT NULL CHECK(unknown_loss IN (0,1)),
 from_ms INTEGER NOT NULL CHECK(from_ms>=0), to_ms INTEGER NOT NULL CHECK(to_ms>=from_ms),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id),
 FOREIGN KEY(profile_id,generation_id) REFERENCES connection_generations(profile_id,generation_id),
 CHECK(known_count IS NOT NULL OR unknown_loss=1)
) STRICT;
CREATE INDEX ix_gap_profile_time ON history_gaps(profile_id,from_ms);

-- F05/F06/F09/F11/F13: saved user definitions, not persisted unbounded parse results.
CREATE TABLE payload_schemas (
 profile_id TEXT NOT NULL, schema_id TEXT NOT NULL CHECK(length(schema_id) BETWEEN 1 AND 64),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 256),
 dialect TEXT NOT NULL CHECK(length(dialect) BETWEEN 1 AND 100),
 schema_json TEXT NOT NULL CHECK(json_valid(schema_json) AND length(CAST(schema_json AS BLOB))<=1048576),
 origin TEXT NOT NULL CHECK(origin IN ('inferred','user')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(profile_id,schema_id), FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id)
) STRICT;
CREATE TABLE saved_searches (
 search_id TEXT PRIMARY KEY CHECK(length(search_id) BETWEEN 1 AND 64),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 256),
 grammar_version INTEGER NOT NULL CHECK(grammar_version>0),
 query_json TEXT NOT NULL CHECK(json_valid(query_json) AND json_type(query_json)='object' AND length(CAST(query_json AS BLOB))<=65536),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0)
) STRICT;
CREATE TABLE saved_search_profiles (
 search_id TEXT NOT NULL, profile_id TEXT NOT NULL,
 PRIMARY KEY(search_id,profile_id),
 FOREIGN KEY(search_id) REFERENCES saved_searches(search_id) ON DELETE CASCADE,
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE workspaces (
 workspace_id TEXT PRIMARY KEY CHECK(length(workspace_id) BETWEEN 1 AND 64),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 256),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 last_opened_ms INTEGER CHECK(last_opened_ms>=0),
 view_state_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(view_state_json) AND json_type(view_state_json)='object' AND length(CAST(view_state_json AS BLOB))<=65536)
) STRICT;
CREATE TABLE workspace_profiles (
 workspace_id TEXT NOT NULL, profile_id TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0 CHECK(sort_order>=0),
 PRIMARY KEY(workspace_id,profile_id),
 FOREIGN KEY(workspace_id) REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id)
) STRICT;
CREATE TABLE publish_drafts (
 workspace_id TEXT NOT NULL, profile_id TEXT NOT NULL, draft_id TEXT NOT NULL CHECK(length(draft_id) BETWEEN 1 AND 64),
 topic TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(topic AS BLOB))<=65535 AND instr(topic,char(0))=0),
 payload BLOB NOT NULL, properties_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(properties_json) AND length(CAST(properties_json AS BLOB))<=65536),
 qos INTEGER NOT NULL CHECK(qos BETWEEN 0 AND 2), retain INTEGER NOT NULL CHECK(retain IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0), updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=0),
 PRIMARY KEY(workspace_id,profile_id,draft_id),
 FOREIGN KEY(workspace_id,profile_id) REFERENCES workspace_profiles(workspace_id,profile_id) ON DELETE CASCADE
) STRICT;
CREATE TABLE keyboard_shortcuts (
 command_key TEXT PRIMARY KEY CHECK(length(command_key) BETWEEN 1 AND 100),
 normalized_chord TEXT NOT NULL UNIQUE CHECK(length(normalized_chord) BETWEEN 1 AND 100)
) STRICT;

-- F10: snapshot and live NDJSON export ledgers. Never store raw OS handles.
CREATE TABLE export_operations (
 export_id TEXT PRIMARY KEY CHECK(length(export_id) BETWEEN 1 AND 64),
 kind TEXT NOT NULL CHECK(kind IN ('snapshot','live')),
 format TEXT NOT NULL CHECK(format IN ('json','ndjson','csv','raw')),
 format_version INTEGER NOT NULL CHECK(format_version>0),
 filter_json TEXT NOT NULL CHECK(json_valid(filter_json) AND json_type(filter_json)='object' AND length(CAST(filter_json AS BLOB))<=65536),
 transform_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(transform_json) AND length(CAST(transform_json AS BLOB))<=65536),
 destination_hint TEXT CHECK(destination_hint IS NULL OR length(destination_hint)<=4096),
 snapshot_high_watermark INTEGER CHECK(snapshot_high_watermark>=0),
 rotation_bytes INTEGER CHECK(rotation_bytes>0),
 state TEXT NOT NULL CHECK(state IN ('preparing','running','stopping','completed','partial','failed','interrupted','canceled')),
 written_count INTEGER NOT NULL DEFAULT 0 CHECK(written_count>=0),
 failed_count INTEGER NOT NULL DEFAULT 0 CHECK(failed_count>=0),
 skipped_count INTEGER NOT NULL DEFAULT 0 CHECK(skipped_count>=0),
 pending_count INTEGER NOT NULL DEFAULT 0 CHECK(pending_count>=0),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=created_at_ms),
 CHECK(kind<>'live' OR format='ndjson'),
 CHECK(kind<>'live' OR snapshot_high_watermark IS NULL),
 CHECK(state<>'completed' OR (failed_count=0 AND skipped_count=0 AND pending_count=0))
) STRICT;
CREATE TABLE export_profiles (
 export_id TEXT NOT NULL, profile_id TEXT NOT NULL,
 PRIMARY KEY(export_id,profile_id),
 FOREIGN KEY(export_id) REFERENCES export_operations(export_id) ON DELETE CASCADE,
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id)
) STRICT;
CREATE TABLE export_manifest_items (
 export_id TEXT NOT NULL, ordinal INTEGER NOT NULL CHECK(ordinal>=0),
 profile_id TEXT NOT NULL, observation_seq INTEGER NOT NULL CHECK(observation_seq>0),
 message_id TEXT NOT NULL CHECK(length(message_id) BETWEEN 1 AND 64),
 state TEXT NOT NULL CHECK(state IN ('pending','written','unavailable','failed')),
 PRIMARY KEY(export_id,ordinal), UNIQUE(export_id,profile_id,observation_seq),
 FOREIGN KEY(export_id,profile_id) REFERENCES export_profiles(export_id,profile_id) ON DELETE CASCADE
 -- No FK to history: eviction must not pin records. Revalidate ID+seq+profile before read.
) STRICT;
CREATE TABLE export_segments (
 export_id TEXT NOT NULL, segment_no INTEGER NOT NULL CHECK(segment_no>=0),
 file_identity TEXT CHECK(file_identity IS NULL OR length(file_identity)<=512),
 relative_name TEXT NOT NULL CHECK(length(relative_name) BETWEEN 1 AND 255 AND instr(relative_name,'/')=0 AND instr(relative_name,char(92))=0 AND instr(relative_name,char(0))=0 AND relative_name NOT IN ('.','..')),
 state TEXT NOT NULL CHECK(state IN ('open','closed','partial','failed')),
 committed_offset INTEGER NOT NULL DEFAULT 0 CHECK(committed_offset>=0),
 committed_records INTEGER NOT NULL DEFAULT 0 CHECK(committed_records>=0),
 digest_sha256 BLOB CHECK(digest_sha256 IS NULL OR length(digest_sha256)=32),
 PRIMARY KEY(export_id,segment_no),
 FOREIGN KEY(export_id) REFERENCES export_operations(export_id) ON DELETE CASCADE
) STRICT;
CREATE UNIQUE INDEX uq_export_open_segment ON export_segments(export_id) WHERE state='open';
CREATE TABLE export_checkpoints (
 export_id TEXT NOT NULL, segment_no INTEGER NOT NULL, checkpoint_no INTEGER NOT NULL CHECK(checkpoint_no>=0),
 committed_offset INTEGER NOT NULL CHECK(committed_offset>=0),
 committed_records INTEGER NOT NULL CHECK(committed_records>=0),
 committed_at_ms INTEGER NOT NULL CHECK(committed_at_ms>=0),
 PRIMARY KEY(export_id,segment_no,checkpoint_no),
 FOREIGN KEY(export_id,segment_no) REFERENCES export_segments(export_id,segment_no) ON DELETE CASCADE
) STRICT;

-- F12 diagnostics, no free-form exception or payload fields.
CREATE TABLE command_receipts (
 request_id TEXT PRIMARY KEY CHECK(length(request_id) BETWEEN 1 AND 128),
 command_kind TEXT NOT NULL CHECK(length(command_kind) BETWEEN 1 AND 100),
 profile_id TEXT, body_sha256 BLOB NOT NULL CHECK(length(body_sha256)=32),
 outcome_code TEXT NOT NULL CHECK(length(outcome_code) BETWEEN 1 AND 100),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0), expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms>=created_at_ms),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id)
) STRICT;
CREATE INDEX ix_command_expiry ON command_receipts(expires_at_ms);
CREATE TABLE diagnostic_events (
 event_seq INTEGER PRIMARY KEY AUTOINCREMENT, at_ms INTEGER NOT NULL CHECK(at_ms>=0),
 profile_id TEXT, operation_ref TEXT CHECK(operation_ref IS NULL OR length(operation_ref)<=128),
 category TEXT NOT NULL CHECK(category IN ('validation','security','network','protocol','storage','capacity','conflict','canceled','unknown_outcome','platform','lifecycle')),
 severity TEXT NOT NULL CHECK(severity IN ('debug','info','warn','error','critical')),
 reason_code TEXT NOT NULL CHECK(length(reason_code) BETWEEN 1 AND 100),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id)
) STRICT;
CREATE INDEX ix_diag_time ON diagnostic_events(at_ms,event_seq);
CREATE INDEX ix_diag_profile_time ON diagnostic_events(profile_id,at_ms,event_seq);
CREATE TABLE metric_buckets (
 profile_id TEXT NOT NULL, metric_key TEXT NOT NULL CHECK(metric_key IN ('inbound_observed','admitted','declined','outbound_submitted','ack_positive','ack_negative','unknown','history_committed','evicted','write_failures','queue_bytes','export_written','export_failed','parse_timeout','reconnect_attempts')),
 bucket_start_ms INTEGER NOT NULL CHECK(bucket_start_ms>=0), bucket_width_ms INTEGER NOT NULL CHECK(bucket_width_ms>0),
 value INTEGER NOT NULL CHECK(value>=0),
 PRIMARY KEY(profile_id,metric_key,bucket_start_ms,bucket_width_ms),
 FOREIGN KEY(profile_id) REFERENCES broker_profiles(profile_id)
) STRICT;
CREATE TABLE recovery_incidents (
 incident_id TEXT PRIMARY KEY CHECK(length(incident_id) BETWEEN 1 AND 64),
 category TEXT NOT NULL CHECK(category IN ('migration','storage','vault','publish','export','shutdown','integrity','queue','scheduler')),
 safe_reference TEXT CHECK(safe_reference IS NULL OR length(safe_reference)<=128),
 reason_code TEXT NOT NULL CHECK(length(reason_code) BETWEEN 1 AND 100),
 state TEXT NOT NULL CHECK(state IN ('open','resolved','acknowledged')),
 detected_at_ms INTEGER NOT NULL CHECK(detected_at_ms>=0), resolved_at_ms INTEGER CHECK(resolved_at_ms>=detected_at_ms),
 CHECK((state='open' AND resolved_at_ms IS NULL) OR (state<>'open' AND resolved_at_ms IS NOT NULL))
) STRICT;

-- F14 later embedded broker: separate server credentials (not outbound profile credentials).
CREATE TABLE embedded_brokers (
 broker_id TEXT PRIMARY KEY CHECK(length(broker_id) BETWEEN 1 AND 64),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 256),
 state TEXT NOT NULL DEFAULT 'stopped' CHECK(state IN ('stopped','starting','running','stopping','failed')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0)
) STRICT;
CREATE TABLE broker_server_identities (
 broker_id TEXT NOT NULL, identity_id TEXT NOT NULL CHECK(length(identity_id) BETWEEN 1 AND 64),
 cert_chain_der_or_pem BLOB NOT NULL CHECK(length(cert_chain_der_or_pem) BETWEEN 1 AND 1048576),
 sha256 BLOB NOT NULL CHECK(length(sha256)=32),
 private_key_vault_handle TEXT NOT NULL UNIQUE CHECK(length(private_key_vault_handle) BETWEEN 1 AND 512),
 PRIMARY KEY(broker_id,identity_id),
 FOREIGN KEY(broker_id) REFERENCES embedded_brokers(broker_id)
) STRICT;
CREATE TABLE broker_listeners (
 broker_id TEXT NOT NULL, listener_id TEXT NOT NULL CHECK(length(listener_id) BETWEEN 1 AND 64),
 bind_host TEXT NOT NULL CHECK(length(bind_host) BETWEEN 1 AND 253 AND instr(bind_host,char(0))=0),
 port INTEGER NOT NULL CHECK(port BETWEEN 1 AND 65535),
 transport TEXT NOT NULL CHECK(transport IN ('tcp','tls','ws','wss')),
 auth_mode TEXT NOT NULL CHECK(auth_mode IN ('anonymous','authenticated')),
 identity_id TEXT,
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 remote_approval_ref TEXT CHECK(remote_approval_ref IS NULL OR length(remote_approval_ref) BETWEEN 1 AND 128),
 PRIMARY KEY(broker_id,listener_id),
 FOREIGN KEY(broker_id) REFERENCES embedded_brokers(broker_id),
 FOREIGN KEY(broker_id,identity_id) REFERENCES broker_server_identities(broker_id,identity_id),
 CHECK((transport IN ('tls','wss') AND identity_id IS NOT NULL) OR (transport IN ('tcp','ws') AND identity_id IS NULL)),
 CHECK(bind_host IN ('127.0.0.1','::1') OR
       (transport IN ('tls','wss') AND auth_mode='authenticated' AND remote_approval_ref IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX uq_enabled_listener_address ON broker_listeners(bind_host,port) WHERE enabled=1;
-- Bind conflicts involving wildcard sockets must additionally be checked by OS.
CREATE TABLE broker_principals (
 broker_id TEXT NOT NULL, principal_id TEXT NOT NULL CHECK(length(principal_id) BETWEEN 1 AND 64),
 username TEXT NOT NULL CHECK(length(CAST(username AS BLOB)) BETWEEN 1 AND 65535 AND instr(username,char(0))=0),
 auth_verifier_ref TEXT NOT NULL UNIQUE CHECK(length(auth_verifier_ref) BETWEEN 1 AND 512),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 PRIMARY KEY(broker_id,principal_id), UNIQUE(broker_id,username),
 FOREIGN KEY(broker_id) REFERENCES embedded_brokers(broker_id)
) STRICT;
CREATE TABLE broker_acl_rules (
 broker_id TEXT NOT NULL, principal_id TEXT NOT NULL, acl_id TEXT NOT NULL CHECK(length(acl_id) BETWEEN 1 AND 64),
 action TEXT NOT NULL CHECK(action IN ('publish','subscribe')),
 filter TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(filter AS BLOB)) BETWEEN 1 AND 65535 AND instr(filter,char(0))=0),
 effect TEXT NOT NULL CHECK(effect IN ('allow','deny')),
 priority INTEGER NOT NULL CHECK(priority>=0),
 PRIMARY KEY(broker_id,principal_id,acl_id),
 FOREIGN KEY(broker_id,principal_id) REFERENCES broker_principals(broker_id,principal_id) ON DELETE CASCADE
) STRICT;
CREATE TABLE broker_client_observations (
 broker_id TEXT NOT NULL, client_connection_id TEXT NOT NULL CHECK(length(client_connection_id) BETWEEN 1 AND 64),
 listener_id TEXT NOT NULL, principal_id TEXT,
 mqtt_client_id TEXT NOT NULL CHECK(length(CAST(mqtt_client_id AS BLOB))<=65535 AND instr(mqtt_client_id,char(0))=0),
 connected_at_ms INTEGER NOT NULL CHECK(connected_at_ms>=0), disconnected_at_ms INTEGER CHECK(disconnected_at_ms>=connected_at_ms),
 PRIMARY KEY(broker_id,client_connection_id),
 FOREIGN KEY(broker_id,listener_id) REFERENCES broker_listeners(broker_id,listener_id),
 FOREIGN KEY(broker_id,principal_id) REFERENCES broker_principals(broker_id,principal_id)
) STRICT;

-- F15/F16 later queue/rule: durable route attempt and enqueue in one SQLite transaction.
-- No dequeue/consumer/TTL/retry/DLQ semantics are enabled by this schema.
CREATE TABLE message_queues (
 queue_id TEXT PRIMARY KEY CHECK(length(queue_id) BETWEEN 1 AND 64),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 256),
 state TEXT NOT NULL DEFAULT 'disabled' CHECK(state IN ('disabled','enabled','archived')),
 max_entries INTEGER NOT NULL CHECK(max_entries>=0), max_bytes INTEGER NOT NULL CHECK(max_bytes>=0),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0)
) STRICT;
CREATE TABLE queue_usage (
 queue_id TEXT PRIMARY KEY, entry_count INTEGER NOT NULL DEFAULT 0 CHECK(entry_count>=0),
 entry_bytes INTEGER NOT NULL DEFAULT 0 CHECK(entry_bytes>=0),
 FOREIGN KEY(queue_id) REFERENCES message_queues(queue_id) ON DELETE CASCADE
) STRICT;
CREATE TRIGGER trg_queue_usage_init AFTER INSERT ON message_queues BEGIN
 INSERT INTO queue_usage(queue_id) VALUES(NEW.queue_id);
END;
CREATE TABLE routing_rules (
 rule_id TEXT PRIMARY KEY CHECK(length(rule_id) BETWEEN 1 AND 64),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 256),
 current_revision INTEGER NOT NULL CHECK(current_revision>0),
 state TEXT NOT NULL DEFAULT 'disabled' CHECK(state IN ('disabled','enabled','archived')),
 FOREIGN KEY(rule_id,current_revision) REFERENCES routing_rule_revisions(rule_id,revision) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE routing_rule_revisions (
 rule_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
 source_profile_id TEXT NOT NULL,
 topic_filter TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(topic_filter AS BLOB)) BETWEEN 1 AND 65535 AND instr(topic_filter,char(0))=0),
 predicate_version INTEGER NOT NULL CHECK(predicate_version>0),
 predicate_json TEXT NOT NULL CHECK(json_valid(predicate_json) AND length(CAST(predicate_json AS BLOB))<=65536),
 target_queue_id TEXT NOT NULL, created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 PRIMARY KEY(rule_id,revision), UNIQUE(rule_id,revision,source_profile_id,target_queue_id),
 FOREIGN KEY(rule_id) REFERENCES routing_rules(rule_id),
 FOREIGN KEY(source_profile_id) REFERENCES broker_profiles(profile_id),
 FOREIGN KEY(target_queue_id) REFERENCES message_queues(queue_id)
) STRICT;
CREATE TABLE route_attempts (
 route_id TEXT PRIMARY KEY CHECK(length(route_id) BETWEEN 1 AND 64),
 rule_id TEXT NOT NULL, rule_revision INTEGER NOT NULL, source_profile_id TEXT NOT NULL, queue_id TEXT NOT NULL,
 source_message_id TEXT NOT NULL CHECK(length(source_message_id) BETWEEN 1 AND 64),
 state TEXT NOT NULL CHECK(state IN ('nonmatch','match_pending','enqueued','failed')),
 evaluated_at_ms INTEGER NOT NULL CHECK(evaluated_at_ms>=0),
 reason_code TEXT CHECK(reason_code IS NULL OR length(reason_code)<=100),
 UNIQUE(rule_id,rule_revision,source_profile_id,source_message_id),
 UNIQUE(route_id,queue_id,source_profile_id,source_message_id),
 FOREIGN KEY(rule_id,rule_revision,source_profile_id,queue_id) REFERENCES routing_rule_revisions(rule_id,revision,source_profile_id,target_queue_id)
) STRICT;
CREATE TABLE queue_entries (
 entry_seq INTEGER PRIMARY KEY AUTOINCREMENT,
 entry_id TEXT NOT NULL UNIQUE CHECK(length(entry_id) BETWEEN 1 AND 64),
 queue_id TEXT NOT NULL, route_id TEXT NOT NULL UNIQUE,
 source_profile_id TEXT NOT NULL, source_message_id TEXT NOT NULL,
 topic TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(topic AS BLOB)) BETWEEN 1 AND 65535 AND instr(topic,char(0))=0 AND instr(topic,'+')=0 AND instr(topic,'#')=0),
 payload BLOB NOT NULL, payload_bytes INTEGER GENERATED ALWAYS AS (length(payload)) STORED,
 metadata_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(metadata_json) AND length(CAST(metadata_json AS BLOB))<=65536),
 enqueued_at_ms INTEGER NOT NULL CHECK(enqueued_at_ms>=0),
 FOREIGN KEY(queue_id) REFERENCES message_queues(queue_id),
 FOREIGN KEY(route_id,queue_id,source_profile_id,source_message_id) REFERENCES route_attempts(route_id,queue_id,source_profile_id,source_message_id)
 -- No source message FK: queue owns immutable bytes even after source history evicts.
) STRICT;
CREATE INDEX ix_queue_entry_order ON queue_entries(queue_id,entry_seq);
CREATE TRIGGER trg_queue_admission BEFORE INSERT ON queue_entries BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='queues' AND enabled=1)
 THEN RAISE(ABORT,'queue feature disabled') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='rules' AND enabled=1)
 THEN RAISE(ABORT,'rule feature disabled') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM message_queues q JOIN queue_usage u USING(queue_id)
 WHERE q.queue_id=NEW.queue_id AND q.state='enabled' AND u.entry_count<q.max_entries AND NEW.payload_bytes<=q.max_bytes-u.entry_bytes)
 THEN RAISE(ABORT,'queue disabled or quota exceeded') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM route_attempts r JOIN routing_rules rr ON rr.rule_id=r.rule_id
 WHERE r.route_id=NEW.route_id AND r.state='match_pending' AND rr.state='enabled' AND rr.current_revision=r.rule_revision)
 THEN RAISE(ABORT,'invalid or stale matched route') END;
END;
CREATE TRIGGER trg_queue_entry_insert AFTER INSERT ON queue_entries BEGIN
 UPDATE queue_usage SET entry_count=entry_count+1,entry_bytes=entry_bytes+NEW.payload_bytes WHERE queue_id=NEW.queue_id;
 UPDATE route_attempts SET state='enqueued' WHERE route_id=NEW.route_id AND state='match_pending';
END;
CREATE TRIGGER trg_queue_entry_delete AFTER DELETE ON queue_entries BEGIN
 UPDATE queue_usage SET entry_count=entry_count-1,entry_bytes=entry_bytes-OLD.payload_bytes WHERE queue_id=OLD.queue_id;
END;

-- F17 later scheduled publishing. The scheduler must not run while gate disabled.
CREATE TABLE scheduled_jobs (
 job_id TEXT PRIMARY KEY CHECK(length(job_id) BETWEEN 1 AND 64),
 current_revision INTEGER NOT NULL CHECK(current_revision>0),
 state TEXT NOT NULL DEFAULT 'disabled' CHECK(state IN ('disabled','enabled','canceled','archived')),
 FOREIGN KEY(job_id,current_revision) REFERENCES scheduled_job_revisions(job_id,revision) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE scheduled_job_revisions (
 job_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
 profile_id TEXT NOT NULL, profile_revision INTEGER NOT NULL,
 topic TEXT NOT NULL COLLATE BINARY CHECK(length(CAST(topic AS BLOB)) BETWEEN 1 AND 65535 AND instr(topic,char(0))=0 AND instr(topic,'+')=0 AND instr(topic,'#')=0),
 payload BLOB NOT NULL, qos INTEGER NOT NULL CHECK(qos BETWEEN 0 AND 2), retain INTEGER NOT NULL CHECK(retain IN (0,1)),
 properties_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(properties_json) AND length(CAST(properties_json AS BLOB))<=65536),
 due_at_ms INTEGER NOT NULL CHECK(due_at_ms>=0), timezone_id TEXT NOT NULL CHECK(length(timezone_id) BETWEEN 1 AND 128),
 recurrence_spec TEXT CHECK(recurrence_spec IS NULL OR (json_valid(recurrence_spec) AND length(CAST(recurrence_spec AS BLOB))<=4096)),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
 PRIMARY KEY(job_id,revision), UNIQUE(job_id,revision,profile_id,profile_revision),
 FOREIGN KEY(job_id) REFERENCES scheduled_jobs(job_id),
 FOREIGN KEY(profile_id,profile_revision) REFERENCES profile_revisions(profile_id,revision)
) STRICT;
CREATE TABLE job_occurrences (
 occurrence_id TEXT PRIMARY KEY CHECK(length(occurrence_id) BETWEEN 1 AND 64),
 job_id TEXT NOT NULL, job_revision INTEGER NOT NULL, profile_id TEXT NOT NULL, profile_revision INTEGER NOT NULL,
 due_at_ms INTEGER NOT NULL CHECK(due_at_ms>=0),
 state TEXT NOT NULL CHECK(state IN ('pending','claimed','submitted','completed','failed','unknown','canceled')),
 claim_token TEXT, claim_expires_at_ms INTEGER CHECK(claim_expires_at_ms>=0),
 publish_operation_id TEXT, reason_code TEXT CHECK(reason_code IS NULL OR length(reason_code)<=100),
 updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=0),
 UNIQUE(job_id,due_at_ms), UNIQUE(profile_id,publish_operation_id),
 FOREIGN KEY(job_id,job_revision,profile_id,profile_revision) REFERENCES scheduled_job_revisions(job_id,revision,profile_id,profile_revision),
 FOREIGN KEY(profile_id,publish_operation_id) REFERENCES publish_operations(profile_id,operation_id),
 CHECK((claim_token IS NULL AND claim_expires_at_ms IS NULL) OR
       (claim_token IS NOT NULL AND length(claim_token) BETWEEN 1 AND 128 AND claim_expires_at_ms IS NOT NULL)),
 CHECK(state<>'claimed' OR (claim_token IS NOT NULL AND publish_operation_id IS NULL)),
 CHECK(state NOT IN ('submitted','completed') OR (claim_token IS NOT NULL AND publish_operation_id IS NOT NULL)),
 CHECK(state NOT IN ('pending','canceled') OR (publish_operation_id IS NULL AND claim_token IS NULL))
) STRICT;
CREATE INDEX ix_occurrence_due ON job_occurrences(due_at_ms,occurrence_id) WHERE state='pending';
CREATE INDEX ix_occurrence_leases ON job_occurrences(claim_expires_at_ms) WHERE state IN ('claimed','submitted');

-- Resource admission caps for canonical observations and individual payloads.
-- A host must also protect physical pages, WAL/journal, temp data and all auxiliary stores.
CREATE TABLE resource_policy (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 max_payload_bytes INTEGER NOT NULL CHECK(max_payload_bytes>0),
 max_observation_count INTEGER NOT NULL CHECK(max_observation_count>=0),
 max_observation_bytes INTEGER NOT NULL CHECK(max_observation_bytes>=0),
 max_queue_global_count INTEGER NOT NULL CHECK(max_queue_global_count>=0),
 max_queue_global_bytes INTEGER NOT NULL CHECK(max_queue_global_bytes>=0)
) STRICT;
INSERT INTO resource_policy VALUES(1,4194304,120000,671088640,100000,536870912);
CREATE TABLE resource_usage (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 observation_count INTEGER NOT NULL CHECK(observation_count>=0),
 observation_bytes INTEGER NOT NULL CHECK(observation_bytes>=0),
 queue_count INTEGER NOT NULL CHECK(queue_count>=0),
 queue_bytes INTEGER NOT NULL CHECK(queue_bytes>=0),
 FOREIGN KEY(singleton) REFERENCES resource_policy(singleton)
) STRICT;
INSERT INTO resource_usage VALUES(1,0,0,0,0);
CREATE TRIGGER trg_observation_budget BEFORE INSERT ON message_observations BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM resource_policy p JOIN resource_usage u USING(singleton)
 WHERE p.singleton=1 AND u.observation_count<p.max_observation_count AND NEW.payload_bytes<=p.max_observation_bytes-u.observation_bytes)
 THEN RAISE(ABORT,'canonical observation quota') END;
END;
CREATE TRIGGER trg_observation_usage_insert AFTER INSERT ON message_observations BEGIN
 UPDATE resource_usage SET observation_count=observation_count+1,observation_bytes=observation_bytes+NEW.payload_bytes WHERE singleton=1;
END;
CREATE TRIGGER trg_observation_usage_delete AFTER DELETE ON message_observations BEGIN
 UPDATE resource_usage SET observation_count=observation_count-1,observation_bytes=observation_bytes-OLD.payload_bytes WHERE singleton=1;
END;
CREATE TRIGGER trg_queue_global_budget BEFORE INSERT ON queue_entries BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM resource_policy p JOIN resource_usage u USING(singleton)
 WHERE p.singleton=1 AND u.queue_count<p.max_queue_global_count AND NEW.payload_bytes<=p.max_queue_global_bytes-u.queue_bytes)
 THEN RAISE(ABORT,'global queue quota') END;
END;
CREATE TRIGGER trg_queue_global_insert AFTER INSERT ON queue_entries BEGIN
 UPDATE resource_usage SET queue_count=queue_count+1,queue_bytes=queue_bytes+NEW.payload_bytes WHERE singleton=1;
END;
CREATE TRIGGER trg_queue_global_delete AFTER DELETE ON queue_entries BEGIN
 UPDATE resource_usage SET queue_count=queue_count-1,queue_bytes=queue_bytes-OLD.payload_bytes WHERE singleton=1;
END;

-- Lifecycle and ownership guards. SQL guards complement typed application commands.
CREATE TRIGGER trg_profile_archive BEFORE UPDATE OF lifecycle ON broker_profiles
WHEN NEW.lifecycle='archived' AND OLD.lifecycle='active' AND EXISTS(
 SELECT 1 FROM connection_generations WHERE profile_id=OLD.profile_id AND state IN ('connecting','connected','disconnecting'))
BEGIN SELECT RAISE(ABORT,'close active connection before archiving profile'); END;

CREATE TRIGGER trg_secret_transition BEFORE UPDATE ON profile_secret_refs
WHEN NEW.profile_id<>OLD.profile_id OR NEW.secret_id<>OLD.secret_id OR NEW.purpose<>OLD.purpose
 OR NEW.storage_kind<>OLD.storage_kind OR NEW.opaque_handle IS NOT OLD.opaque_handle OR NEW.created_at_ms<>OLD.created_at_ms
 OR NOT(NEW.state=OLD.state OR (OLD.state='staged' AND NEW.state IN ('active','retired'))
 OR (OLD.state='active' AND NEW.state='retiring') OR (OLD.state='retiring' AND NEW.state='retired'))
BEGIN SELECT RAISE(ABORT,'immutable secret identity or invalid transition'); END;
CREATE TRIGGER trg_secret_in_use BEFORE UPDATE OF state ON profile_secret_refs
WHEN OLD.state='active' AND NEW.state<>'active' AND EXISTS(
 SELECT 1 FROM profile_revisions r LEFT JOIN client_identities i
 ON i.profile_id=r.profile_id AND i.identity_id=r.client_identity_id
 WHERE r.profile_id=OLD.profile_id AND OLD.secret_id IN(r.password_secret_id,r.websocket_secret_id,i.key_secret_id,i.passphrase_secret_id)
 AND (EXISTS(SELECT 1 FROM broker_profiles p WHERE p.profile_id=r.profile_id AND p.current_revision=r.revision AND p.lifecycle='active')
 OR EXISTS(SELECT 1 FROM connection_generations c WHERE c.profile_id=r.profile_id AND c.revision=r.revision AND c.state IN('connecting','connected','disconnecting'))))
BEGIN SELECT RAISE(ABORT,'secret still used by active configuration or live connection'); END;

CREATE TRIGGER trg_ca_member_insert_lock BEFORE INSERT ON ca_trust_members WHEN EXISTS(
 SELECT 1 FROM profile_revisions WHERE profile_id=NEW.profile_id AND trust_set_id=NEW.trust_set_id)
BEGIN SELECT RAISE(ABORT,'referenced CA trust set is immutable; rotate via new set'); END;
CREATE TRIGGER trg_ca_member_delete_lock BEFORE DELETE ON ca_trust_members WHEN EXISTS(
 SELECT 1 FROM profile_revisions WHERE profile_id=OLD.profile_id AND trust_set_id=OLD.trust_set_id)
BEGIN SELECT RAISE(ABORT,'referenced CA trust set is immutable'); END;
CREATE TRIGGER trg_identity_cert_insert_lock BEFORE INSERT ON client_identity_chain WHEN EXISTS(
 SELECT 1 FROM profile_revisions WHERE profile_id=NEW.profile_id AND client_identity_id=NEW.identity_id)
BEGIN SELECT RAISE(ABORT,'referenced client identity chain is immutable'); END;
CREATE TRIGGER trg_identity_cert_delete_lock BEFORE DELETE ON client_identity_chain WHEN EXISTS(
 SELECT 1 FROM profile_revisions WHERE profile_id=OLD.profile_id AND client_identity_id=OLD.identity_id)
BEGIN SELECT RAISE(ABORT,'referenced client identity chain is immutable'); END;

CREATE TRIGGER trg_session_identity BEFORE UPDATE ON mqtt_sessions
WHEN NEW.profile_id<>OLD.profile_id OR NEW.session_id<>OLD.session_id OR NEW.client_id<>OLD.client_id
 OR NEW.protocol<>OLD.protocol OR NEW.origin_revision<>OLD.origin_revision OR NEW.created_at_ms<>OLD.created_at_ms
 OR (OLD.state IN ('expired','invalidated') AND NEW.state<>OLD.state)
BEGIN SELECT RAISE(ABORT,'invalid MQTT session transition'); END;

CREATE TRIGGER trg_connection_open BEFORE INSERT ON connection_generations BEGIN
 SELECT CASE WHEN NEW.state<>'connecting' OR NEW.connack_accepted<>0 OR NEW.session_id IS NOT NULL OR NEW.tls_verified<>0
 THEN RAISE(ABORT,'new connection must start connecting') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM broker_profiles p WHERE p.profile_id=NEW.profile_id AND p.current_revision=NEW.revision AND p.lifecycle='active')
 THEN RAISE(ABORT,'stale or inactive profile') END;
END;
CREATE TRIGGER trg_connection_transition BEFORE UPDATE ON connection_generations BEGIN
 SELECT CASE WHEN NEW.profile_id<>OLD.profile_id OR NEW.generation_id<>OLD.generation_id OR NEW.revision<>OLD.revision
 OR NEW.transport<>OLD.transport OR NEW.mqtt_version<>OLD.mqtt_version OR NEW.started_at_ms<>OLD.started_at_ms
 OR (OLD.session_id IS NOT NULL AND NEW.session_id IS NOT OLD.session_id)
 OR (OLD.connack_accepted=1 AND NEW.session_present IS NOT OLD.session_present)
 OR NEW.connack_accepted<OLD.connack_accepted OR NEW.tls_verified<OLD.tls_verified
 OR (OLD.negotiated_tls IS NOT NULL AND NEW.negotiated_tls IS NOT OLD.negotiated_tls)
 OR OLD.state IN ('closed','failed','canceled')
 OR NOT(NEW.state=OLD.state OR (OLD.state='connecting' AND NEW.state IN ('connected','failed','canceled','closed'))
 OR (OLD.state='connected' AND NEW.state IN ('disconnecting','closed','failed'))
 OR (OLD.state='disconnecting' AND NEW.state IN ('closed','failed')))
 THEN RAISE(ABORT,'invalid connection generation transition') END;
 SELECT CASE WHEN NEW.connack_accepted=1 AND NOT EXISTS(
 SELECT 1 FROM mqtt_sessions s JOIN profile_revisions r ON r.profile_id=NEW.profile_id AND r.revision=NEW.revision
 JOIN profile_revisions ro ON ro.profile_id=s.profile_id AND ro.revision=s.origin_revision
 WHERE s.profile_id=NEW.profile_id AND s.session_id=NEW.session_id AND s.client_id=r.client_id AND s.protocol=r.mqtt_version
 AND ro.host=r.host AND ro.port=r.port AND ro.transport=r.transport AND ro.websocket_path IS r.websocket_path
 AND ro.client_id=r.client_id AND ro.mqtt_version=r.mqtt_version)
 THEN RAISE(ABORT,'session/client identity mismatch') END;
 SELECT CASE WHEN OLD.connack_accepted=0 AND NEW.connack_accepted=1 AND NEW.session_present=0 AND EXISTS(
 SELECT 1 FROM connection_generations WHERE profile_id=NEW.profile_id AND session_id=NEW.session_id AND connack_accepted=1)
 THEN RAISE(ABORT,'fresh connection requires a new MQTT session') END;
 SELECT CASE WHEN NEW.tls_verified=1 AND NEW.negotiated_tls='1.2' AND EXISTS(
 SELECT 1 FROM profile_revisions WHERE profile_id=NEW.profile_id AND revision=NEW.revision AND min_tls='1.3')
 THEN RAISE(ABORT,'TLS version below configured minimum') END;
 SELECT CASE WHEN OLD.state='connecting' AND NEW.state='connected' AND NOT EXISTS(
 SELECT 1 FROM broker_profiles p JOIN mqtt_sessions s ON s.profile_id=p.profile_id
 WHERE p.profile_id=NEW.profile_id AND p.lifecycle='active' AND p.current_revision=NEW.revision
 AND s.session_id=NEW.session_id AND s.state='active')
 THEN RAISE(ABORT,'stale connection success') END;
END;

CREATE TRIGGER trg_subscription_revision BEFORE UPDATE ON subscription_intents
WHEN NEW.profile_id<>OLD.profile_id OR NEW.subscription_id<>OLD.subscription_id OR NEW.filter<>OLD.filter
 OR NEW.revision<>OLD.revision+1 OR NEW.updated_at_ms<OLD.updated_at_ms
BEGIN SELECT RAISE(ABORT,'subscription revision conflict'); END;
CREATE TRIGGER trg_subscription_batch_open BEFORE INSERT ON subscription_batches
WHEN NEW.state<>'pending' OR NOT EXISTS(
 SELECT 1 FROM connection_generations WHERE profile_id=NEW.profile_id AND generation_id=NEW.generation_id AND session_id=NEW.session_id AND state='connected')
BEGIN SELECT RAISE(ABORT,'subscription requires current connected generation'); END;
CREATE TRIGGER trg_subscription_item_identity BEFORE INSERT ON subscription_batch_items
WHEN NOT EXISTS(SELECT 1 FROM subscription_intents i JOIN subscription_batches b ON b.profile_id=i.profile_id
 WHERE i.profile_id=NEW.profile_id AND i.subscription_id=NEW.subscription_id AND i.revision=NEW.intent_revision
 AND i.filter=NEW.filter_snapshot AND i.requested_qos=NEW.qos_snapshot AND b.batch_id=NEW.batch_id AND b.state='pending'
 AND ((b.action='subscribe' AND i.desired=1) OR (b.action='unsubscribe' AND i.desired=0)))
BEGIN SELECT RAISE(ABORT,'subscription item is stale or inconsistent'); END;
CREATE TRIGGER trg_subscription_item_update BEFORE UPDATE ON subscription_batch_items
WHEN NEW.profile_id<>OLD.profile_id OR NEW.batch_id<>OLD.batch_id OR NEW.item_no<>OLD.item_no
 OR NEW.subscription_id<>OLD.subscription_id OR NEW.intent_revision<>OLD.intent_revision
 OR NEW.filter_snapshot<>OLD.filter_snapshot OR NEW.qos_snapshot<>OLD.qos_snapshot OR NEW.options_json<>OLD.options_json
 OR (OLD.state<>'pending' AND NEW.state<>OLD.state)
BEGIN SELECT RAISE(ABORT,'subscription snapshot immutable or terminal outcome'); END;

CREATE TRIGGER trg_publish_admit BEFORE INSERT ON publish_operations BEGIN
 SELECT CASE WHEN NEW.state<>'reserved' THEN RAISE(ABORT,'publish must start reserved') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM connection_generations c JOIN broker_profiles p USING(profile_id)
 WHERE c.profile_id=NEW.profile_id AND c.generation_id=NEW.generation_id AND c.revision=NEW.profile_revision
 AND p.lifecycle='active' AND c.state='connected'
 AND NEW.qos<=coalesce(c.effective_max_qos,2) AND (NEW.retain=0 OR coalesce(c.retain_available,1)=1)
 AND (c.effective_packet_max IS NULL OR length(NEW.payload)<c.effective_packet_max)
 AND (c.mqtt_version='5.0' OR json(NEW.properties_json)='{}'))
 THEN RAISE(ABORT,'invalid publish target or negotiated capability') END;
END;
CREATE TRIGGER trg_publish_transition BEFORE UPDATE ON publish_operations BEGIN
 SELECT CASE WHEN NEW.profile_id<>OLD.profile_id OR NEW.operation_id<>OLD.operation_id OR NEW.request_id<>OLD.request_id
 OR NEW.generation_id<>OLD.generation_id OR NEW.profile_revision<>OLD.profile_revision OR NEW.topic<>OLD.topic
 OR NEW.payload<>OLD.payload OR NEW.qos<>OLD.qos OR NEW.retain<>OLD.retain OR NEW.properties_json<>OLD.properties_json
 OR NEW.created_at_ms<>OLD.created_at_ms OR NEW.updated_at_ms<OLD.updated_at_ms
 OR NOT(NEW.state=OLD.state OR (OLD.state='reserved' AND NEW.state IN ('submitted','failed','canceled','unknown'))
 OR (OLD.state='submitted' AND NEW.state IN ('sent','acknowledged','failed','unknown')))
 THEN RAISE(ABORT,'immutable publish intent or invalid outcome transition') END;
 SELECT CASE WHEN OLD.state='reserved' AND NEW.state='submitted' AND NOT EXISTS(
 SELECT 1 FROM connection_generations WHERE profile_id=NEW.profile_id AND generation_id=NEW.generation_id AND state='connected')
 THEN RAISE(ABORT,'publish generation no longer connected') END;
END;
CREATE TRIGGER trg_publish_initial_outcome AFTER INSERT ON publish_operations BEGIN
 INSERT INTO publish_outcomes(profile_id,operation_id,state,at_ms,reason_code) VALUES(NEW.profile_id,NEW.operation_id,NEW.state,NEW.updated_at_ms,NEW.reason_code);
END;
CREATE TRIGGER trg_publish_outcome AFTER UPDATE OF state ON publish_operations WHEN NEW.state<>OLD.state BEGIN
 INSERT INTO publish_outcomes(profile_id,operation_id,state,at_ms,reason_code) VALUES(NEW.profile_id,NEW.operation_id,NEW.state,NEW.updated_at_ms,NEW.reason_code);
END;
CREATE TRIGGER trg_observation_valid BEFORE INSERT ON message_observations BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM history_profile_policy WHERE profile_id=NEW.profile_id AND storage_mode='persistent')
 THEN RAISE(ABORT,'memory-only profile uses volatile message history') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM connection_generations WHERE profile_id=NEW.profile_id AND generation_id=NEW.generation_id
 AND session_id=NEW.session_id AND connack_accepted=1)
 THEN RAISE(ABORT,'message requires accepted MQTT connection') END;
 SELECT CASE WHEN NEW.direction='outbound' AND NOT EXISTS(SELECT 1 FROM publish_operations p
 WHERE p.profile_id=NEW.profile_id AND p.operation_id=NEW.publish_operation_id AND p.generation_id=NEW.generation_id
 AND p.topic=NEW.topic AND p.payload=NEW.payload AND p.qos=NEW.qos AND p.retain=NEW.retain AND p.state IN ('submitted','sent','acknowledged','unknown','failed'))
 THEN RAISE(ABORT,'outbound observation must match immutable publish intent') END;
END;

CREATE TRIGGER trg_history_global_policy_shrink BEFORE UPDATE ON history_global_policy
WHEN EXISTS(SELECT 1 FROM history_global_usage WHERE singleton=1 AND (ordinary_count>NEW.ordinary_max_count OR ordinary_bytes>NEW.ordinary_max_bytes OR pin_count>NEW.pin_max_count OR pin_bytes>NEW.pin_max_bytes))
BEGIN SELECT RAISE(ABORT,'evict ordinary history or resolve pins before reducing quota'); END;
CREATE TRIGGER trg_history_profile_policy_shrink BEFORE UPDATE ON history_profile_policy
WHEN NEW.profile_id<>OLD.profile_id OR EXISTS(SELECT 1 FROM history_profile_usage WHERE profile_id=OLD.profile_id AND
 (ordinary_count>NEW.max_count OR ordinary_bytes>NEW.max_bytes OR pin_count>NEW.pin_max_count OR pin_bytes>NEW.pin_max_bytes))
 OR EXISTS(SELECT 1 FROM history_topic_usage u LEFT JOIN history_topic_policy t ON u.profile_id=t.profile_id AND u.topic=t.topic
 WHERE u.profile_id=OLD.profile_id AND (u.item_count>coalesce(t.max_count,NEW.per_topic_max_count) OR u.item_bytes>coalesce(t.max_bytes,NEW.per_topic_max_bytes)))
BEGIN SELECT RAISE(ABORT,'evict history or resolve pins before reducing quota'); END;
CREATE TRIGGER trg_history_topic_policy_insert BEFORE INSERT ON history_topic_policy
WHEN EXISTS(SELECT 1 FROM history_topic_usage WHERE profile_id=NEW.profile_id AND topic=NEW.topic AND (item_count>NEW.max_count OR item_bytes>NEW.max_bytes))
BEGIN SELECT RAISE(ABORT,'evict topic history before reducing quota'); END;
CREATE TRIGGER trg_history_topic_policy_update BEFORE UPDATE ON history_topic_policy
WHEN NEW.profile_id<>OLD.profile_id OR NEW.topic<>OLD.topic OR EXISTS(
 SELECT 1 FROM history_topic_usage WHERE profile_id=OLD.profile_id AND topic=OLD.topic AND (item_count>NEW.max_count OR item_bytes>NEW.max_bytes))
BEGIN SELECT RAISE(ABORT,'evict topic history before reducing quota'); END;
CREATE TRIGGER trg_history_topic_policy_delete BEFORE DELETE ON history_topic_policy
WHEN EXISTS(SELECT 1 FROM history_topic_usage u JOIN history_profile_policy p USING(profile_id)
 WHERE u.profile_id=OLD.profile_id AND u.topic=OLD.topic AND (u.item_count>p.per_topic_max_count OR u.item_bytes>p.per_topic_max_bytes))
BEGIN SELECT RAISE(ABORT,'default quota would be exceeded'); END;
CREATE TRIGGER trg_queue_policy_shrink BEFORE UPDATE ON message_queues
WHEN NEW.queue_id<>OLD.queue_id OR EXISTS(SELECT 1 FROM queue_usage WHERE queue_id=OLD.queue_id AND
 (entry_count>NEW.max_entries OR entry_bytes>NEW.max_bytes))
BEGIN SELECT RAISE(ABORT,'resolve queue entries before reducing quota'); END;
CREATE TRIGGER trg_resource_policy_shrink BEFORE UPDATE ON resource_policy
WHEN EXISTS(SELECT 1 FROM resource_usage WHERE singleton=1 AND (observation_count>NEW.max_observation_count OR observation_bytes>NEW.max_observation_bytes OR queue_count>NEW.max_queue_global_count OR queue_bytes>NEW.max_queue_global_bytes))
BEGIN SELECT RAISE(ABORT,'resolve stored records before reducing global resource quota'); END;

CREATE TRIGGER trg_export_state BEFORE UPDATE ON export_operations
WHEN NEW.export_id<>OLD.export_id OR NEW.kind<>OLD.kind OR NEW.format<>OLD.format OR NEW.format_version<>OLD.format_version
 OR NEW.filter_json<>OLD.filter_json OR NEW.transform_json<>OLD.transform_json OR NEW.destination_hint IS NOT OLD.destination_hint
 OR NEW.snapshot_high_watermark IS NOT OLD.snapshot_high_watermark OR NEW.rotation_bytes IS NOT OLD.rotation_bytes
 OR NEW.created_at_ms<>OLD.created_at_ms OR NEW.updated_at_ms<OLD.updated_at_ms
 OR NEW.written_count<OLD.written_count OR NEW.failed_count<OLD.failed_count OR NEW.skipped_count<OLD.skipped_count
 OR NOT(NEW.state=OLD.state OR (OLD.state='preparing' AND NEW.state IN ('running','failed','canceled','interrupted'))
 OR (OLD.state='running' AND NEW.state IN ('stopping','completed','partial','failed','interrupted','canceled'))
 OR (OLD.state='stopping' AND NEW.state IN ('completed','partial','failed','interrupted','canceled')))
BEGIN SELECT RAISE(ABORT,'invalid export transition or immutable plan changed'); END;
CREATE TRIGGER trg_export_start_scope BEFORE UPDATE OF state ON export_operations
WHEN NEW.state='running' AND OLD.state='preparing' AND NOT EXISTS(SELECT 1 FROM export_profiles WHERE export_id=NEW.export_id)
BEGIN SELECT RAISE(ABORT,'export requires explicit broker scope'); END;
CREATE TRIGGER trg_export_scope_insert BEFORE INSERT ON export_profiles WHEN EXISTS(SELECT 1 FROM export_operations WHERE export_id=NEW.export_id AND state<>'preparing')
BEGIN SELECT RAISE(ABORT,'export scope locked'); END;
CREATE TRIGGER trg_export_scope_update BEFORE UPDATE ON export_profiles
WHEN (NEW.export_id<>OLD.export_id OR NEW.profile_id<>OLD.profile_id) AND EXISTS(
 SELECT 1 FROM export_operations WHERE export_id IN (OLD.export_id,NEW.export_id) AND state<>'preparing')
BEGIN SELECT RAISE(ABORT,'export scope locked'); END;
CREATE TRIGGER trg_export_scope_delete BEFORE DELETE ON export_profiles WHEN EXISTS(SELECT 1 FROM export_operations WHERE export_id=OLD.export_id AND state<>'preparing')
BEGIN SELECT RAISE(ABORT,'export scope locked'); END;
CREATE TRIGGER trg_export_checkpoint BEFORE UPDATE ON export_segments
WHEN NEW.export_id<>OLD.export_id OR NEW.segment_no<>OLD.segment_no OR NEW.relative_name<>OLD.relative_name
 OR (OLD.file_identity IS NOT NULL AND NEW.file_identity IS NOT OLD.file_identity)
 OR NEW.committed_offset<OLD.committed_offset OR NEW.committed_records<OLD.committed_records
 OR (OLD.state<>'open' AND NEW.state<>OLD.state)
BEGIN SELECT RAISE(ABORT,'invalid segment checkpoint'); END;

CREATE TRIGGER trg_route_attempt_insert BEFORE INSERT ON route_attempts
WHEN NEW.state='enqueued' OR NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='rules' AND enabled=1)
 OR NOT EXISTS(SELECT 1 FROM routing_rules WHERE rule_id=NEW.rule_id AND current_revision=NEW.rule_revision AND state='enabled')
BEGIN SELECT RAISE(ABORT,'rule route is disabled, stale or not yet enqueued'); END;
CREATE TRIGGER trg_route_attempt_update BEFORE UPDATE ON route_attempts
WHEN NEW.route_id<>OLD.route_id OR NEW.rule_id<>OLD.rule_id OR NEW.rule_revision<>OLD.rule_revision
 OR NEW.source_profile_id<>OLD.source_profile_id OR NEW.queue_id<>OLD.queue_id OR NEW.source_message_id<>OLD.source_message_id
 OR NEW.evaluated_at_ms<>OLD.evaluated_at_ms
 OR NOT(NEW.state=OLD.state OR (OLD.state='match_pending' AND NEW.state IN ('enqueued','failed')))
 OR (NEW.state='enqueued' AND OLD.state<>'enqueued' AND NOT EXISTS(SELECT 1 FROM queue_entries WHERE route_id=OLD.route_id))
BEGIN SELECT RAISE(ABORT,'invalid route transition'); END;
CREATE TRIGGER trg_job_occurrence_insert BEFORE INSERT ON job_occurrences BEGIN
 SELECT CASE WHEN NEW.state<>'pending' OR NEW.publish_operation_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='scheduler' AND enabled=1)
 THEN RAISE(ABORT,'scheduler disabled or invalid initial occurrence') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM scheduled_jobs j WHERE j.job_id=NEW.job_id AND j.current_revision=NEW.job_revision AND j.state='enabled')
 THEN RAISE(ABORT,'job disabled or stale revision') END;
END;
CREATE TRIGGER trg_job_occurrence_update BEFORE UPDATE ON job_occurrences BEGIN
 SELECT CASE WHEN NEW.occurrence_id<>OLD.occurrence_id OR NEW.job_id<>OLD.job_id OR NEW.job_revision<>OLD.job_revision
 OR NEW.profile_id<>OLD.profile_id OR NEW.profile_revision<>OLD.profile_revision OR NEW.due_at_ms<>OLD.due_at_ms
 OR NEW.updated_at_ms<OLD.updated_at_ms
 OR (OLD.claim_token IS NOT NULL AND NEW.claim_token IS NOT OLD.claim_token AND NOT(OLD.state='claimed' AND NEW.state='canceled' AND OLD.publish_operation_id IS NULL AND NEW.claim_token IS NULL AND NEW.claim_expires_at_ms IS NULL))
 OR (OLD.publish_operation_id IS NOT NULL AND NEW.publish_operation_id IS NOT OLD.publish_operation_id)
 OR NOT(NEW.state=OLD.state OR (OLD.state='pending' AND NEW.state IN ('claimed','failed','canceled'))
 OR (OLD.state='claimed' AND NEW.state IN ('submitted','failed','unknown','canceled'))
 OR (OLD.state='submitted' AND NEW.state IN ('completed','failed','unknown')))
 THEN RAISE(ABORT,'invalid scheduler claim or transition') END;
 SELECT CASE WHEN NEW.state='claimed' AND OLD.state='pending' AND
 (NEW.claim_expires_at_ms<=NEW.updated_at_ms OR NEW.due_at_ms>NEW.updated_at_ms OR
 NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='scheduler' AND enabled=1)
 OR NOT EXISTS(SELECT 1 FROM scheduled_jobs j JOIN broker_profiles p ON p.profile_id=NEW.profile_id
 WHERE j.job_id=NEW.job_id AND j.current_revision=NEW.job_revision AND j.state='enabled' AND p.lifecycle='active' AND p.current_revision=NEW.profile_revision))
 THEN RAISE(ABORT,'job not due, stale, disabled or invalid lease') END;
 SELECT CASE WHEN NEW.publish_operation_id IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM publish_operations p JOIN scheduled_job_revisions r ON r.job_id=NEW.job_id AND r.revision=NEW.job_revision
 WHERE p.profile_id=NEW.profile_id AND p.operation_id=NEW.publish_operation_id AND p.profile_revision=NEW.profile_revision
 AND p.topic=r.topic AND p.payload=r.payload AND p.qos=r.qos AND p.retain=r.retain AND p.properties_json=r.properties_json)
 THEN RAISE(ABORT,'scheduler publish intent mismatch') END;
 SELECT CASE WHEN NEW.state='completed' AND NOT EXISTS(SELECT 1 FROM publish_operations p WHERE p.profile_id=NEW.profile_id
 AND p.operation_id=NEW.publish_operation_id AND p.state IN ('sent','acknowledged'))
 THEN RAISE(ABORT,'job completion requires actual publish outcome') END;
END;

CREATE TRIGGER trg_immutable_profile_revisions BEFORE UPDATE ON profile_revisions BEGIN SELECT RAISE(ABORT,'profile_revisions immutable'); END;

CREATE TRIGGER trg_immutable_ca_certificates BEFORE UPDATE ON ca_certificates BEGIN SELECT RAISE(ABORT,'ca_certificates immutable'); END;

CREATE TRIGGER trg_immutable_ca_trust_sets BEFORE UPDATE ON ca_trust_sets BEGIN SELECT RAISE(ABORT,'ca_trust_sets immutable'); END;

CREATE TRIGGER trg_immutable_ca_trust_members BEFORE UPDATE ON ca_trust_members BEGIN SELECT RAISE(ABORT,'ca_trust_members immutable'); END;

CREATE TRIGGER trg_immutable_client_identities BEFORE UPDATE ON client_identities BEGIN SELECT RAISE(ABORT,'client_identities immutable'); END;

CREATE TRIGGER trg_immutable_client_identity_chain BEFORE UPDATE ON client_identity_chain BEGIN SELECT RAISE(ABORT,'client_identity_chain immutable'); END;

CREATE TRIGGER trg_immutable_message_observations BEFORE UPDATE ON message_observations BEGIN SELECT RAISE(ABORT,'message_observations immutable'); END;

CREATE TRIGGER trg_immutable_ordinary_history BEFORE UPDATE ON ordinary_history BEGIN SELECT RAISE(ABORT,'ordinary_history immutable'); END;

CREATE TRIGGER trg_immutable_message_pins BEFORE UPDATE ON message_pins BEGIN SELECT RAISE(ABORT,'message_pins immutable'); END;

CREATE TRIGGER trg_immutable_publish_outcomes BEFORE UPDATE ON publish_outcomes BEGIN SELECT RAISE(ABORT,'publish_outcomes immutable'); END;

CREATE TRIGGER trg_immutable_routing_rule_revisions BEFORE UPDATE ON routing_rule_revisions BEGIN SELECT RAISE(ABORT,'routing_rule_revisions immutable'); END;

CREATE TRIGGER trg_immutable_scheduled_job_revisions BEFORE UPDATE ON scheduled_job_revisions BEGIN SELECT RAISE(ABORT,'scheduled_job_revisions immutable'); END;

CREATE TRIGGER trg_immutable_queue_entries BEFORE UPDATE ON queue_entries BEGIN SELECT RAISE(ABORT,'queue_entries immutable'); END;

CREATE TRIGGER trg_immutable_export_checkpoints BEFORE UPDATE ON export_checkpoints BEGIN SELECT RAISE(ABORT,'export_checkpoints immutable'); END;

CREATE TRIGGER trg_gate_embedded_brokers_insert BEFORE INSERT ON embedded_brokers WHEN (NEW.state IN ('starting','running')) AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='embedded_broker' AND enabled=1) BEGIN SELECT RAISE(ABORT,'embedded_broker feature disabled'); END;

CREATE TRIGGER trg_gate_embedded_brokers_update BEFORE UPDATE ON embedded_brokers WHEN (NEW.state IN ('starting','running')) AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='embedded_broker' AND enabled=1) BEGIN SELECT RAISE(ABORT,'embedded_broker feature disabled'); END;

CREATE TRIGGER trg_gate_broker_listeners_insert BEFORE INSERT ON broker_listeners WHEN (NEW.enabled=1) AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='embedded_broker' AND enabled=1) BEGIN SELECT RAISE(ABORT,'embedded_broker feature disabled'); END;

CREATE TRIGGER trg_gate_broker_listeners_update BEFORE UPDATE ON broker_listeners WHEN (NEW.enabled=1) AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='embedded_broker' AND enabled=1) BEGIN SELECT RAISE(ABORT,'embedded_broker feature disabled'); END;

CREATE TRIGGER trg_gate_message_queues_insert BEFORE INSERT ON message_queues WHEN (NEW.state='enabled') AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='queues' AND enabled=1) BEGIN SELECT RAISE(ABORT,'queues feature disabled'); END;

CREATE TRIGGER trg_gate_message_queues_update BEFORE UPDATE ON message_queues WHEN (NEW.state='enabled') AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='queues' AND enabled=1) BEGIN SELECT RAISE(ABORT,'queues feature disabled'); END;

CREATE TRIGGER trg_gate_routing_rules_insert BEFORE INSERT ON routing_rules WHEN (NEW.state='enabled') AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='rules' AND enabled=1) BEGIN SELECT RAISE(ABORT,'rules feature disabled'); END;

CREATE TRIGGER trg_gate_routing_rules_update BEFORE UPDATE ON routing_rules WHEN (NEW.state='enabled') AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='rules' AND enabled=1) BEGIN SELECT RAISE(ABORT,'rules feature disabled'); END;

CREATE TRIGGER trg_gate_scheduled_jobs_insert BEFORE INSERT ON scheduled_jobs WHEN (NEW.state='enabled') AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='scheduler' AND enabled=1) BEGIN SELECT RAISE(ABORT,'scheduler feature disabled'); END;

CREATE TRIGGER trg_gate_scheduled_jobs_update BEFORE UPDATE ON scheduled_jobs WHEN (NEW.state='enabled') AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='scheduler' AND enabled=1) BEGIN SELECT RAISE(ABORT,'scheduler feature disabled'); END;

CREATE TRIGGER trg_gate_remote_insert BEFORE INSERT ON broker_listeners WHEN NEW.enabled=1 AND NEW.bind_host NOT IN ('127.0.0.1','::1') AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='remote_listener' AND enabled=1) BEGIN SELECT RAISE(ABORT,'remote listener disabled'); END;

CREATE TRIGGER trg_gate_remote_update BEFORE UPDATE ON broker_listeners WHEN NEW.enabled=1 AND NEW.bind_host NOT IN ('127.0.0.1','::1') AND NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='remote_listener' AND enabled=1) BEGIN SELECT RAISE(ABORT,'remote listener disabled'); END;

CREATE TRIGGER trg_payload_limit_message_observations_insert BEFORE INSERT ON message_observations WHEN NOT EXISTS(SELECT 1 FROM resource_policy WHERE singleton=1 AND length(NEW.payload)<=max_payload_bytes) BEGIN SELECT RAISE(ABORT,'payload exceeds configured limit'); END;

CREATE TRIGGER trg_payload_limit_publish_operations_insert BEFORE INSERT ON publish_operations WHEN NOT EXISTS(SELECT 1 FROM resource_policy WHERE singleton=1 AND length(NEW.payload)<=max_payload_bytes) BEGIN SELECT RAISE(ABORT,'payload exceeds configured limit'); END;

CREATE TRIGGER trg_payload_limit_publish_templates_insert BEFORE INSERT ON publish_templates WHEN NOT EXISTS(SELECT 1 FROM resource_policy WHERE singleton=1 AND length(NEW.payload)<=max_payload_bytes) BEGIN SELECT RAISE(ABORT,'payload exceeds configured limit'); END;

CREATE TRIGGER trg_payload_limit_publish_templates_update BEFORE UPDATE ON publish_templates WHEN NOT EXISTS(SELECT 1 FROM resource_policy WHERE singleton=1 AND length(NEW.payload)<=max_payload_bytes) BEGIN SELECT RAISE(ABORT,'payload exceeds configured limit'); END;

CREATE TRIGGER trg_payload_limit_publish_drafts_insert BEFORE INSERT ON publish_drafts WHEN NOT EXISTS(SELECT 1 FROM resource_policy WHERE singleton=1 AND length(NEW.payload)<=max_payload_bytes) BEGIN SELECT RAISE(ABORT,'payload exceeds configured limit'); END;

CREATE TRIGGER trg_payload_limit_publish_drafts_update BEFORE UPDATE ON publish_drafts WHEN NOT EXISTS(SELECT 1 FROM resource_policy WHERE singleton=1 AND length(NEW.payload)<=max_payload_bytes) BEGIN SELECT RAISE(ABORT,'payload exceeds configured limit'); END;

CREATE TRIGGER trg_payload_limit_queue_entries_insert BEFORE INSERT ON queue_entries WHEN NOT EXISTS(SELECT 1 FROM resource_policy WHERE singleton=1 AND length(NEW.payload)<=max_payload_bytes) BEGIN SELECT RAISE(ABORT,'payload exceeds configured limit'); END;

CREATE TRIGGER trg_payload_limit_scheduled_job_revisions_insert BEFORE INSERT ON scheduled_job_revisions WHEN NOT EXISTS(SELECT 1 FROM resource_policy WHERE singleton=1 AND length(NEW.payload)<=max_payload_bytes) BEGIN SELECT RAISE(ABORT,'payload exceeds configured limit'); END;

CREATE VIEW v_retained_messages AS
 SELECT m.observation_seq,m.message_id,m.profile_id,m.topic,m.observed_at_ms,m.direction,m.qos,m.retain,m.payload_bytes,
        EXISTS(SELECT 1 FROM ordinary_history h WHERE h.observation_seq=m.observation_seq) AS ordinary_retained,
        EXISTS(SELECT 1 FROM message_pins p WHERE p.observation_seq=m.observation_seq) AS pinned
 FROM message_observations m
 WHERE EXISTS(SELECT 1 FROM ordinary_history h WHERE h.observation_seq=m.observation_seq)
 OR EXISTS(SELECT 1 FROM message_pins p WHERE p.observation_seq=m.observation_seq);
CREATE VIEW v_unowned_observations AS
 SELECT observation_seq,profile_id,payload_bytes FROM message_observations m
 WHERE NOT EXISTS(SELECT 1 FROM ordinary_history h WHERE h.observation_seq=m.observation_seq)
 AND NOT EXISTS(SELECT 1 FROM message_pins p WHERE p.observation_seq=m.observation_seq);
CREATE VIEW v_history_usage_check AS
 SELECT u.ordinary_count AS tracked_ordinary_count, (SELECT count(*) FROM ordinary_history) AS actual_ordinary_count,
 u.ordinary_bytes AS tracked_ordinary_bytes, (SELECT coalesce(sum(payload_bytes),0) FROM ordinary_history) AS actual_ordinary_bytes,
 u.pin_count AS tracked_pin_count, (SELECT count(*) FROM message_pins) AS actual_pin_count,
 u.pin_bytes AS tracked_pin_bytes, (SELECT coalesce(sum(payload_bytes),0) FROM message_pins) AS actual_pin_bytes
 FROM history_global_usage u WHERE singleton=1;

-- Child FK lookup coverage (for parent validation and scoped deletion).
CREATE INDEX "ix_fk_broker_client_observations_0" ON "broker_client_observations" ("broker_id","principal_id");
CREATE INDEX "ix_fk_broker_client_observations_1" ON "broker_client_observations" ("broker_id","listener_id");
CREATE INDEX "ix_fk_broker_listeners_0" ON "broker_listeners" ("broker_id","identity_id");
CREATE INDEX "ix_fk_broker_profiles_0" ON "broker_profiles" ("profile_id","current_revision");
CREATE INDEX "ix_fk_ca_trust_members_0" ON "ca_trust_members" ("profile_id","ca_id");
CREATE INDEX "ix_fk_client_identities_0" ON "client_identities" ("profile_id","passphrase_secret_id","passphrase_role");
CREATE INDEX "ix_fk_client_identities_1" ON "client_identities" ("profile_id","key_secret_id","key_role");
CREATE INDEX "ix_fk_command_receipts_0" ON "command_receipts" ("profile_id");
CREATE INDEX "ix_fk_connection_generations_0" ON "connection_generations" ("profile_id","session_id","mqtt_version");
CREATE INDEX "ix_fk_connection_generations_1" ON "connection_generations" ("profile_id","revision","transport","mqtt_version");
CREATE INDEX "ix_fk_export_profiles_0" ON "export_profiles" ("profile_id");
CREATE INDEX "ix_fk_history_clear_operations_0" ON "history_clear_operations" ("profile_id");
CREATE INDEX "ix_fk_history_gaps_0" ON "history_gaps" ("profile_id","generation_id");
CREATE INDEX "ix_fk_job_occurrences_1" ON "job_occurrences" ("job_id","job_revision","profile_id","profile_revision");
CREATE INDEX "ix_fk_message_observations_0" ON "message_observations" ("profile_id","generation_id","publish_operation_id");
CREATE INDEX "ix_fk_message_pins_0" ON "message_pins" ("profile_id","observation_seq","payload_bytes");
CREATE INDEX "ix_fk_ordinary_history_0" ON "ordinary_history" ("profile_id","observation_seq","topic","payload_bytes");
CREATE INDEX "ix_fk_profile_revisions_0" ON "profile_revisions" ("profile_id","websocket_secret_id","ws_role");
CREATE INDEX "ix_fk_profile_revisions_1" ON "profile_revisions" ("profile_id","password_secret_id","password_role");
CREATE INDEX "ix_fk_profile_revisions_2" ON "profile_revisions" ("profile_id","client_identity_id");
CREATE INDEX "ix_fk_profile_revisions_3" ON "profile_revisions" ("profile_id","trust_set_id");
CREATE INDEX "ix_fk_queue_entries_0" ON "queue_entries" ("route_id","queue_id","source_profile_id","source_message_id");
CREATE INDEX "ix_fk_route_attempts_0" ON "route_attempts" ("rule_id","rule_revision","source_profile_id","queue_id");
CREATE INDEX "ix_fk_routing_rule_revisions_0" ON "routing_rule_revisions" ("target_queue_id");
CREATE INDEX "ix_fk_routing_rule_revisions_1" ON "routing_rule_revisions" ("source_profile_id");
CREATE INDEX "ix_fk_routing_rules_0" ON "routing_rules" ("rule_id","current_revision");
CREATE INDEX "ix_fk_saved_search_profiles_0" ON "saved_search_profiles" ("profile_id");
CREATE INDEX "ix_fk_scheduled_job_revisions_0" ON "scheduled_job_revisions" ("profile_id","profile_revision");
CREATE INDEX "ix_fk_scheduled_jobs_0" ON "scheduled_jobs" ("job_id","current_revision");
CREATE INDEX "ix_fk_subscription_batch_items_0" ON "subscription_batch_items" ("profile_id","subscription_id");
CREATE INDEX "ix_fk_subscription_batches_0" ON "subscription_batches" ("profile_id","generation_id","session_id");
CREATE INDEX "ix_fk_subscription_effective_0" ON "subscription_effective" ("profile_id","subscription_id");
CREATE INDEX "ix_fk_workspace_profiles_0" ON "workspace_profiles" ("profile_id");


CREATE INDEX ix_session_origin ON mqtt_sessions(profile_id,origin_revision);
CREATE INDEX ix_effective_generation ON subscription_effective(profile_id,ack_generation_id,session_id);
CREATE TRIGGER trg_session_create BEFORE INSERT ON mqtt_sessions
WHEN NOT EXISTS(SELECT 1 FROM profile_revisions WHERE profile_id=NEW.profile_id AND revision=NEW.origin_revision
 AND mqtt_version=NEW.protocol AND client_id=NEW.client_id)
BEGIN SELECT RAISE(ABORT,'session origin configuration mismatch'); END;
CREATE TRIGGER trg_manifest_identity BEFORE UPDATE ON export_manifest_items
WHEN NEW.export_id<>OLD.export_id OR NEW.ordinal<>OLD.ordinal OR NEW.profile_id<>OLD.profile_id OR NEW.observation_seq<>OLD.observation_seq
 OR NEW.message_id<>OLD.message_id OR (OLD.state<>'pending' AND NEW.state<>OLD.state)
BEGIN SELECT RAISE(ABORT,'manifest identity immutable or terminal item'); END;
CREATE TRIGGER trg_export_initial BEFORE INSERT ON export_operations
WHEN NEW.state<>'preparing' OR NEW.written_count<>0 OR NEW.failed_count<>0 OR NEW.skipped_count<>0 OR NEW.pending_count<>0
BEGIN SELECT RAISE(ABORT,'export must start preparing'); END;
CREATE TRIGGER trg_export_complete BEFORE UPDATE OF state ON export_operations
WHEN NEW.state='completed' AND OLD.state<>'completed' AND
 (EXISTS(SELECT 1 FROM export_segments WHERE export_id=NEW.export_id AND state<>'closed') OR
  EXISTS(SELECT 1 FROM export_manifest_items WHERE export_id=NEW.export_id AND state<>'written'))
BEGIN SELECT RAISE(ABORT,'export has unfinished segments or manifest items'); END;
CREATE TRIGGER trg_routing_revision BEFORE UPDATE ON routing_rules
WHEN NEW.rule_id<>OLD.rule_id OR NEW.current_revision NOT IN(OLD.current_revision,OLD.current_revision+1)
 OR (OLD.state='archived' AND NEW.state<>'archived')
BEGIN SELECT RAISE(ABORT,'invalid rule revision'); END;
CREATE TRIGGER trg_job_revision BEFORE UPDATE ON scheduled_jobs
WHEN NEW.job_id<>OLD.job_id OR NEW.current_revision NOT IN(OLD.current_revision,OLD.current_revision+1)
 OR (OLD.state IN('archived','canceled') AND NEW.state<>OLD.state)
BEGIN SELECT RAISE(ABORT,'invalid job revision'); END;

CREATE TRIGGER trg_effective_insert BEFORE INSERT ON subscription_effective BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM subscription_intents i JOIN connection_generations c ON c.profile_id=i.profile_id
 WHERE i.profile_id=NEW.profile_id AND i.subscription_id=NEW.subscription_id AND i.revision=NEW.intent_revision
 AND c.generation_id=NEW.ack_generation_id AND c.session_id=NEW.session_id
 AND (NEW.state='unknown' OR c.state='connected')
 AND (NEW.state<>'active' OR (i.desired=1 AND NEW.granted_qos<=i.requested_qos))
 AND (NEW.state<>'removed' OR i.desired=0))
 THEN RAISE(ABORT,'stale subscription acknowledgement or incompatible state') END;
END;

CREATE TRIGGER trg_effective_update BEFORE UPDATE ON subscription_effective BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM subscription_intents i JOIN connection_generations c ON c.profile_id=i.profile_id
 WHERE i.profile_id=NEW.profile_id AND i.subscription_id=NEW.subscription_id AND i.revision=NEW.intent_revision
 AND c.generation_id=NEW.ack_generation_id AND c.session_id=NEW.session_id
 AND (NEW.state='unknown' OR c.state='connected')
 AND (NEW.state<>'active' OR (i.desired=1 AND NEW.granted_qos<=i.requested_qos))
 AND (NEW.state<>'removed' OR i.desired=0))
 THEN RAISE(ABORT,'stale subscription acknowledgement or incompatible state') END;
END;

CREATE TRIGGER trg_filter_subscription_intents_insert BEFORE INSERT ON subscription_intents
WHEN (instr(NEW.filter,'#')>0 AND (instr(NEW.filter,'#')<>length(NEW.filter) OR (length(NEW.filter)>1 AND substr(NEW.filter,-2,1)<>'/')))
 OR ('/'||NEW.filter||'/') GLOB '*[^/]+*' OR ('/'||NEW.filter||'/') GLOB '*+[^/]*'
BEGIN SELECT RAISE(ABORT,'invalid MQTT wildcard filter'); END;

CREATE TRIGGER trg_filter_subscription_intents_update BEFORE UPDATE ON subscription_intents
WHEN (instr(NEW.filter,'#')>0 AND (instr(NEW.filter,'#')<>length(NEW.filter) OR (length(NEW.filter)>1 AND substr(NEW.filter,-2,1)<>'/')))
 OR ('/'||NEW.filter||'/') GLOB '*[^/]+*' OR ('/'||NEW.filter||'/') GLOB '*+[^/]*'
BEGIN SELECT RAISE(ABORT,'invalid MQTT wildcard filter'); END;

CREATE TRIGGER trg_filter_subscription_preset_items_insert BEFORE INSERT ON subscription_preset_items
WHEN (instr(NEW.filter,'#')>0 AND (instr(NEW.filter,'#')<>length(NEW.filter) OR (length(NEW.filter)>1 AND substr(NEW.filter,-2,1)<>'/')))
 OR ('/'||NEW.filter||'/') GLOB '*[^/]+*' OR ('/'||NEW.filter||'/') GLOB '*+[^/]*'
BEGIN SELECT RAISE(ABORT,'invalid MQTT wildcard filter'); END;

CREATE TRIGGER trg_filter_subscription_preset_items_update BEFORE UPDATE ON subscription_preset_items
WHEN (instr(NEW.filter,'#')>0 AND (instr(NEW.filter,'#')<>length(NEW.filter) OR (length(NEW.filter)>1 AND substr(NEW.filter,-2,1)<>'/')))
 OR ('/'||NEW.filter||'/') GLOB '*[^/]+*' OR ('/'||NEW.filter||'/') GLOB '*+[^/]*'
BEGIN SELECT RAISE(ABORT,'invalid MQTT wildcard filter'); END;

CREATE TRIGGER trg_filter_routing_rule_revisions_insert BEFORE INSERT ON routing_rule_revisions
WHEN (instr(NEW.topic_filter,'#')>0 AND (instr(NEW.topic_filter,'#')<>length(NEW.topic_filter) OR (length(NEW.topic_filter)>1 AND substr(NEW.topic_filter,-2,1)<>'/')))
 OR ('/'||NEW.topic_filter||'/') GLOB '*[^/]+*' OR ('/'||NEW.topic_filter||'/') GLOB '*+[^/]*'
BEGIN SELECT RAISE(ABORT,'invalid MQTT wildcard filter'); END;

CREATE TRIGGER trg_filter_broker_acl_rules_insert BEFORE INSERT ON broker_acl_rules
WHEN (instr(NEW.filter,'#')>0 AND (instr(NEW.filter,'#')<>length(NEW.filter) OR (length(NEW.filter)>1 AND substr(NEW.filter,-2,1)<>'/')))
 OR ('/'||NEW.filter||'/') GLOB '*[^/]+*' OR ('/'||NEW.filter||'/') GLOB '*+[^/]*'
BEGIN SELECT RAISE(ABORT,'invalid MQTT wildcard filter'); END;

CREATE TRIGGER trg_filter_broker_acl_rules_update BEFORE UPDATE ON broker_acl_rules
WHEN (instr(NEW.filter,'#')>0 AND (instr(NEW.filter,'#')<>length(NEW.filter) OR (length(NEW.filter)>1 AND substr(NEW.filter,-2,1)<>'/')))
 OR ('/'||NEW.filter||'/') GLOB '*[^/]+*' OR ('/'||NEW.filter||'/') GLOB '*+[^/]*'
BEGIN SELECT RAISE(ABORT,'invalid MQTT wildcard filter'); END;

CREATE TRIGGER trg_no_replace_broker_profiles BEFORE INSERT ON broker_profiles WHEN EXISTS(SELECT 1 FROM broker_profiles WHERE profile_id=NEW.profile_id) BEGIN SELECT RAISE(ABORT,'existing immutable identity'); END;

CREATE TRIGGER trg_no_replace_profile_revisions BEFORE INSERT ON profile_revisions WHEN EXISTS(SELECT 1 FROM profile_revisions WHERE profile_id=NEW.profile_id AND revision=NEW.revision) BEGIN SELECT RAISE(ABORT,'existing immutable identity'); END;

CREATE TRIGGER trg_no_replace_ca_certificates BEFORE INSERT ON ca_certificates WHEN EXISTS(SELECT 1 FROM ca_certificates WHERE profile_id=NEW.profile_id AND ca_id=NEW.ca_id) BEGIN SELECT RAISE(ABORT,'existing immutable identity'); END;

CREATE TRIGGER trg_no_replace_client_identities BEFORE INSERT ON client_identities WHEN EXISTS(SELECT 1 FROM client_identities WHERE profile_id=NEW.profile_id AND identity_id=NEW.identity_id) BEGIN SELECT RAISE(ABORT,'existing immutable identity'); END;

CREATE TRIGGER trg_no_replace_connection_generations BEFORE INSERT ON connection_generations WHEN EXISTS(SELECT 1 FROM connection_generations WHERE profile_id=NEW.profile_id AND generation_id=NEW.generation_id) BEGIN SELECT RAISE(ABORT,'existing immutable identity'); END;

CREATE TRIGGER trg_no_replace_message_observations BEFORE INSERT ON message_observations WHEN EXISTS(SELECT 1 FROM message_observations WHERE message_id=NEW.message_id) BEGIN SELECT RAISE(ABORT,'existing immutable identity'); END;

CREATE TRIGGER trg_no_replace_publish_operations BEFORE INSERT ON publish_operations WHEN EXISTS(SELECT 1 FROM publish_operations WHERE profile_id=NEW.profile_id AND operation_id=NEW.operation_id) BEGIN SELECT RAISE(ABORT,'existing immutable identity'); END;

CREATE TRIGGER trg_no_replace_route_attempts BEFORE INSERT ON route_attempts WHEN EXISTS(SELECT 1 FROM route_attempts WHERE route_id=NEW.route_id) BEGIN SELECT RAISE(ABORT,'existing immutable identity'); END;

CREATE TRIGGER trg_no_replace_job_occurrences BEFORE INSERT ON job_occurrences WHEN EXISTS(SELECT 1 FROM job_occurrences WHERE occurrence_id=NEW.occurrence_id) BEGIN SELECT RAISE(ABORT,'existing immutable identity'); END;


CREATE UNIQUE INDEX uq_occurrence_claim_token ON job_occurrences(claim_token) WHERE claim_token IS NOT NULL;
CREATE TRIGGER trg_queue_copy_fidelity BEFORE INSERT ON queue_entries
WHEN EXISTS(SELECT 1 FROM message_observations WHERE message_id=NEW.source_message_id)
 AND NOT EXISTS(SELECT 1 FROM message_observations WHERE message_id=NEW.source_message_id
 AND profile_id=NEW.source_profile_id AND topic=NEW.topic AND payload=NEW.payload)
BEGIN SELECT RAISE(ABORT,'queued payload differs from source observation'); END;
CREATE TRIGGER trg_export_manifest_plan BEFORE INSERT ON export_manifest_items
WHEN NOT EXISTS(SELECT 1 FROM export_operations e WHERE e.export_id=NEW.export_id AND e.kind='snapshot' AND e.state='preparing'
 AND e.snapshot_high_watermark IS NOT NULL AND NEW.observation_seq<=e.snapshot_high_watermark) OR NEW.state<>'pending'
 OR NOT EXISTS(SELECT 1 FROM message_observations m WHERE m.observation_seq=NEW.observation_seq
 AND m.profile_id=NEW.profile_id AND m.message_id=NEW.message_id)
BEGIN SELECT RAISE(ABORT,'manifest must capture an exact existing observation within planned scope'); END;
CREATE TRIGGER trg_export_completion_file BEFORE UPDATE OF state ON export_operations
WHEN NEW.state='completed' AND OLD.state<>'completed' AND NOT EXISTS(SELECT 1 FROM export_segments WHERE export_id=NEW.export_id AND state='closed')
BEGIN SELECT RAISE(ABORT,'export completion requires closed segment'); END;
CREATE TRIGGER trg_job_submission_gate BEFORE UPDATE OF state ON job_occurrences
WHEN OLD.state='claimed' AND NEW.state='submitted' AND (NOT EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='scheduler' AND enabled=1)
 OR NOT EXISTS(SELECT 1 FROM scheduled_jobs j JOIN broker_profiles p ON p.profile_id=NEW.profile_id
 WHERE j.job_id=NEW.job_id AND j.current_revision=NEW.job_revision AND j.state='enabled' AND p.lifecycle='active' AND p.current_revision=NEW.profile_revision))
BEGIN SELECT RAISE(ABORT,'job became disabled or stale before submission'); END;
CREATE TRIGGER trg_publish_memory_policy BEFORE INSERT ON publish_operations WHEN EXISTS(
 SELECT 1 FROM history_profile_policy WHERE profile_id=NEW.profile_id AND storage_mode='memory_only')
BEGIN SELECT RAISE(ABORT,'memory-only profile uses volatile publish ledger'); END;

-- Auxiliary per-table row/logical-byte ceilings; trusted core prunes/compacts according to policy.
-- Logical bytes comprise variable text/BLOB values plus fixed 128 bytes/row allowance.
-- They are NOT an estimate of SQLite physical file size or WAL/index allocation.
CREATE TABLE auxiliary_budgets (
 domain TEXT PRIMARY KEY,
 max_rows INTEGER NOT NULL CHECK(max_rows>=0), max_logical_bytes INTEGER NOT NULL CHECK(max_logical_bytes>=0)
) STRICT;
CREATE TABLE auxiliary_usage (
 domain TEXT PRIMARY KEY, row_count INTEGER NOT NULL CHECK(row_count>=0),
 logical_bytes INTEGER NOT NULL CHECK(logical_bytes>=0),
 FOREIGN KEY(domain) REFERENCES auxiliary_budgets(domain) ON DELETE RESTRICT
) STRICT;
CREATE TRIGGER trg_aux_budget_shrink BEFORE UPDATE ON auxiliary_budgets
WHEN NEW.domain<>OLD.domain OR EXISTS(SELECT 1 FROM auxiliary_usage WHERE domain=OLD.domain
 AND (row_count>NEW.max_rows OR logical_bytes>NEW.max_logical_bytes))
BEGIN SELECT RAISE(ABORT,'prune auxiliary domain before reducing budget'); END;

INSERT INTO auxiliary_budgets VALUES('broker_profiles',1000,16777216);
INSERT INTO auxiliary_usage VALUES('broker_profiles',0,0);
CREATE TRIGGER trg_aux_broker_profiles_admit BEFORE INSERT ON "broker_profiles" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_profiles'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."display_name" AS BLOB)),0)+coalesce(length(CAST(NEW."lifecycle" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_profiles_insert AFTER INSERT ON "broker_profiles" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."display_name" AS BLOB)),0)+coalesce(length(CAST(NEW."lifecycle" AS BLOB)),0)) WHERE domain='broker_profiles';
END;
CREATE TRIGGER trg_aux_broker_profiles_delete AFTER DELETE ON "broker_profiles" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."display_name" AS BLOB)),0)+coalesce(length(CAST(OLD."lifecycle" AS BLOB)),0)) WHERE domain='broker_profiles';
END;
CREATE TRIGGER trg_aux_broker_profiles_update BEFORE UPDATE ON "broker_profiles" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_profiles'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."display_name" AS BLOB)),0)+coalesce(length(CAST(NEW."lifecycle" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."display_name" AS BLOB)),0)+coalesce(length(CAST(OLD."lifecycle" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_profiles_updated AFTER UPDATE ON "broker_profiles" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."display_name" AS BLOB)),0)+coalesce(length(CAST(NEW."lifecycle" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."display_name" AS BLOB)),0)+coalesce(length(CAST(OLD."lifecycle" AS BLOB)),0)) WHERE domain='broker_profiles';
END;

INSERT INTO auxiliary_budgets VALUES('profile_revisions',100000,134217728);
INSERT INTO auxiliary_usage VALUES('profile_revisions',0,0);
CREATE TRIGGER trg_aux_profile_revisions_admit BEFORE INSERT ON "profile_revisions" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='profile_revisions'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."host" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(NEW."websocket_path" AS BLOB)),0)+coalesce(length(CAST(NEW."websocket_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_id" AS BLOB)),0)+coalesce(length(CAST(NEW."username" AS BLOB)),0)+coalesce(length(CAST(NEW."password_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_mode" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."min_tls" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_profile_revisions_insert AFTER INSERT ON "profile_revisions" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."host" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(NEW."websocket_path" AS BLOB)),0)+coalesce(length(CAST(NEW."websocket_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_id" AS BLOB)),0)+coalesce(length(CAST(NEW."username" AS BLOB)),0)+coalesce(length(CAST(NEW."password_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_mode" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."min_tls" AS BLOB)),0)) WHERE domain='profile_revisions';
END;
CREATE TRIGGER trg_aux_profile_revisions_delete AFTER DELETE ON "profile_revisions" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."host" AS BLOB)),0)+coalesce(length(CAST(OLD."transport" AS BLOB)),0)+coalesce(length(CAST(OLD."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(OLD."websocket_path" AS BLOB)),0)+coalesce(length(CAST(OLD."websocket_secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_id" AS BLOB)),0)+coalesce(length(CAST(OLD."username" AS BLOB)),0)+coalesce(length(CAST(OLD."password_secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_mode" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."min_tls" AS BLOB)),0)) WHERE domain='profile_revisions';
END;
CREATE TRIGGER trg_aux_profile_revisions_update BEFORE UPDATE ON "profile_revisions" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='profile_revisions'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."host" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(NEW."websocket_path" AS BLOB)),0)+coalesce(length(CAST(NEW."websocket_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_id" AS BLOB)),0)+coalesce(length(CAST(NEW."username" AS BLOB)),0)+coalesce(length(CAST(NEW."password_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_mode" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."min_tls" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."host" AS BLOB)),0)+coalesce(length(CAST(OLD."transport" AS BLOB)),0)+coalesce(length(CAST(OLD."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(OLD."websocket_path" AS BLOB)),0)+coalesce(length(CAST(OLD."websocket_secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_id" AS BLOB)),0)+coalesce(length(CAST(OLD."username" AS BLOB)),0)+coalesce(length(CAST(OLD."password_secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_mode" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."min_tls" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_profile_revisions_updated AFTER UPDATE ON "profile_revisions" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."host" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(NEW."websocket_path" AS BLOB)),0)+coalesce(length(CAST(NEW."websocket_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_id" AS BLOB)),0)+coalesce(length(CAST(NEW."username" AS BLOB)),0)+coalesce(length(CAST(NEW."password_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_mode" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."min_tls" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."host" AS BLOB)),0)+coalesce(length(CAST(OLD."transport" AS BLOB)),0)+coalesce(length(CAST(OLD."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(OLD."websocket_path" AS BLOB)),0)+coalesce(length(CAST(OLD."websocket_secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_id" AS BLOB)),0)+coalesce(length(CAST(OLD."username" AS BLOB)),0)+coalesce(length(CAST(OLD."password_secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_mode" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."min_tls" AS BLOB)),0)) WHERE domain='profile_revisions';
END;

INSERT INTO auxiliary_budgets VALUES('profile_secret_refs',100000,67108864);
INSERT INTO auxiliary_usage VALUES('profile_secret_refs',0,0);
CREATE TRIGGER trg_aux_profile_secret_refs_admit BEFORE INSERT ON "profile_secret_refs" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='profile_secret_refs'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."purpose" AS BLOB)),0)+coalesce(length(CAST(NEW."storage_kind" AS BLOB)),0)+coalesce(length(CAST(NEW."opaque_handle" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_profile_secret_refs_insert AFTER INSERT ON "profile_secret_refs" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."purpose" AS BLOB)),0)+coalesce(length(CAST(NEW."storage_kind" AS BLOB)),0)+coalesce(length(CAST(NEW."opaque_handle" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='profile_secret_refs';
END;
CREATE TRIGGER trg_aux_profile_secret_refs_delete AFTER DELETE ON "profile_secret_refs" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."purpose" AS BLOB)),0)+coalesce(length(CAST(OLD."storage_kind" AS BLOB)),0)+coalesce(length(CAST(OLD."opaque_handle" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='profile_secret_refs';
END;
CREATE TRIGGER trg_aux_profile_secret_refs_update BEFORE UPDATE ON "profile_secret_refs" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='profile_secret_refs'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."purpose" AS BLOB)),0)+coalesce(length(CAST(NEW."storage_kind" AS BLOB)),0)+coalesce(length(CAST(NEW."opaque_handle" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."purpose" AS BLOB)),0)+coalesce(length(CAST(OLD."storage_kind" AS BLOB)),0)+coalesce(length(CAST(OLD."opaque_handle" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_profile_secret_refs_updated AFTER UPDATE ON "profile_secret_refs" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."purpose" AS BLOB)),0)+coalesce(length(CAST(NEW."storage_kind" AS BLOB)),0)+coalesce(length(CAST(NEW."opaque_handle" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."purpose" AS BLOB)),0)+coalesce(length(CAST(OLD."storage_kind" AS BLOB)),0)+coalesce(length(CAST(OLD."opaque_handle" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='profile_secret_refs';
END;

INSERT INTO auxiliary_budgets VALUES('ca_certificates',10000,67108864);
INSERT INTO auxiliary_usage VALUES('ca_certificates',0,0);
CREATE TRIGGER trg_aux_ca_certificates_admit BEFORE INSERT ON "ca_certificates" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='ca_certificates'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ca_id" AS BLOB)),0)+coalesce(length(CAST(NEW."der_bytes" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."subject" AS BLOB)),0)+coalesce(length(CAST(NEW."issuer" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_ca_certificates_insert AFTER INSERT ON "ca_certificates" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ca_id" AS BLOB)),0)+coalesce(length(CAST(NEW."der_bytes" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."subject" AS BLOB)),0)+coalesce(length(CAST(NEW."issuer" AS BLOB)),0)) WHERE domain='ca_certificates';
END;
CREATE TRIGGER trg_aux_ca_certificates_delete AFTER DELETE ON "ca_certificates" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."ca_id" AS BLOB)),0)+coalesce(length(CAST(OLD."der_bytes" AS BLOB)),0)+coalesce(length(CAST(OLD."sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."subject" AS BLOB)),0)+coalesce(length(CAST(OLD."issuer" AS BLOB)),0)) WHERE domain='ca_certificates';
END;
CREATE TRIGGER trg_aux_ca_certificates_update BEFORE UPDATE ON "ca_certificates" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='ca_certificates'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ca_id" AS BLOB)),0)+coalesce(length(CAST(NEW."der_bytes" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."subject" AS BLOB)),0)+coalesce(length(CAST(NEW."issuer" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."ca_id" AS BLOB)),0)+coalesce(length(CAST(OLD."der_bytes" AS BLOB)),0)+coalesce(length(CAST(OLD."sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."subject" AS BLOB)),0)+coalesce(length(CAST(OLD."issuer" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_ca_certificates_updated AFTER UPDATE ON "ca_certificates" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ca_id" AS BLOB)),0)+coalesce(length(CAST(NEW."der_bytes" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."subject" AS BLOB)),0)+coalesce(length(CAST(NEW."issuer" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."ca_id" AS BLOB)),0)+coalesce(length(CAST(OLD."der_bytes" AS BLOB)),0)+coalesce(length(CAST(OLD."sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."subject" AS BLOB)),0)+coalesce(length(CAST(OLD."issuer" AS BLOB)),0)) WHERE domain='ca_certificates';
END;

INSERT INTO auxiliary_budgets VALUES('ca_trust_sets',100000,33554432);
INSERT INTO auxiliary_usage VALUES('ca_trust_sets',0,0);
CREATE TRIGGER trg_aux_ca_trust_sets_admit BEFORE INSERT ON "ca_trust_sets" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='ca_trust_sets'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_ca_trust_sets_insert AFTER INSERT ON "ca_trust_sets" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0)) WHERE domain='ca_trust_sets';
END;
CREATE TRIGGER trg_aux_ca_trust_sets_delete AFTER DELETE ON "ca_trust_sets" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_set_id" AS BLOB)),0)) WHERE domain='ca_trust_sets';
END;
CREATE TRIGGER trg_aux_ca_trust_sets_update BEFORE UPDATE ON "ca_trust_sets" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='ca_trust_sets'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_set_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_ca_trust_sets_updated AFTER UPDATE ON "ca_trust_sets" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_set_id" AS BLOB)),0)) WHERE domain='ca_trust_sets';
END;

INSERT INTO auxiliary_budgets VALUES('ca_trust_members',100000,33554432);
INSERT INTO auxiliary_usage VALUES('ca_trust_members',0,0);
CREATE TRIGGER trg_aux_ca_trust_members_admit BEFORE INSERT ON "ca_trust_members" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='ca_trust_members'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ca_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_ca_trust_members_insert AFTER INSERT ON "ca_trust_members" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ca_id" AS BLOB)),0)) WHERE domain='ca_trust_members';
END;
CREATE TRIGGER trg_aux_ca_trust_members_delete AFTER DELETE ON "ca_trust_members" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(OLD."ca_id" AS BLOB)),0)) WHERE domain='ca_trust_members';
END;
CREATE TRIGGER trg_aux_ca_trust_members_update BEFORE UPDATE ON "ca_trust_members" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='ca_trust_members'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ca_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(OLD."ca_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_ca_trust_members_updated AFTER UPDATE ON "ca_trust_members" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ca_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."trust_set_id" AS BLOB)),0)+coalesce(length(CAST(OLD."ca_id" AS BLOB)),0)) WHERE domain='ca_trust_members';
END;

INSERT INTO auxiliary_budgets VALUES('client_identities',10000,16777216);
INSERT INTO auxiliary_usage VALUES('client_identities',0,0);
CREATE TRIGGER trg_aux_client_identities_admit BEFORE INSERT ON "client_identities" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='client_identities'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."key_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."passphrase_secret_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_client_identities_insert AFTER INSERT ON "client_identities" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."key_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."passphrase_secret_id" AS BLOB)),0)) WHERE domain='client_identities';
END;
CREATE TRIGGER trg_aux_client_identities_delete AFTER DELETE ON "client_identities" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."key_secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."passphrase_secret_id" AS BLOB)),0)) WHERE domain='client_identities';
END;
CREATE TRIGGER trg_aux_client_identities_update BEFORE UPDATE ON "client_identities" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='client_identities'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."key_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."passphrase_secret_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."key_secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."passphrase_secret_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_client_identities_updated AFTER UPDATE ON "client_identities" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."key_secret_id" AS BLOB)),0)+coalesce(length(CAST(NEW."passphrase_secret_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."key_secret_id" AS BLOB)),0)+coalesce(length(CAST(OLD."passphrase_secret_id" AS BLOB)),0)) WHERE domain='client_identities';
END;

INSERT INTO auxiliary_budgets VALUES('client_identity_chain',100000,134217728);
INSERT INTO auxiliary_usage VALUES('client_identity_chain',0,0);
CREATE TRIGGER trg_aux_client_identity_chain_admit BEFORE INSERT ON "client_identity_chain" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='client_identity_chain'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."der_bytes" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."subject" AS BLOB)),0)+coalesce(length(CAST(NEW."issuer" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_client_identity_chain_insert AFTER INSERT ON "client_identity_chain" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."der_bytes" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."subject" AS BLOB)),0)+coalesce(length(CAST(NEW."issuer" AS BLOB)),0)) WHERE domain='client_identity_chain';
END;
CREATE TRIGGER trg_aux_client_identity_chain_delete AFTER DELETE ON "client_identity_chain" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."der_bytes" AS BLOB)),0)+coalesce(length(CAST(OLD."sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."subject" AS BLOB)),0)+coalesce(length(CAST(OLD."issuer" AS BLOB)),0)) WHERE domain='client_identity_chain';
END;
CREATE TRIGGER trg_aux_client_identity_chain_update BEFORE UPDATE ON "client_identity_chain" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='client_identity_chain'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."der_bytes" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."subject" AS BLOB)),0)+coalesce(length(CAST(NEW."issuer" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."der_bytes" AS BLOB)),0)+coalesce(length(CAST(OLD."sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."subject" AS BLOB)),0)+coalesce(length(CAST(OLD."issuer" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_client_identity_chain_updated AFTER UPDATE ON "client_identity_chain" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."der_bytes" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."subject" AS BLOB)),0)+coalesce(length(CAST(NEW."issuer" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."der_bytes" AS BLOB)),0)+coalesce(length(CAST(OLD."sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."subject" AS BLOB)),0)+coalesce(length(CAST(OLD."issuer" AS BLOB)),0)) WHERE domain='client_identity_chain';
END;

INSERT INTO auxiliary_budgets VALUES('mqtt_sessions',10000,33554432);
INSERT INTO auxiliary_usage VALUES('mqtt_sessions',0,0);
CREATE TRIGGER trg_aux_mqtt_sessions_admit BEFORE INSERT ON "mqtt_sessions" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='mqtt_sessions'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_id" AS BLOB)),0)+coalesce(length(CAST(NEW."protocol" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_mqtt_sessions_insert AFTER INSERT ON "mqtt_sessions" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_id" AS BLOB)),0)+coalesce(length(CAST(NEW."protocol" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='mqtt_sessions';
END;
CREATE TRIGGER trg_aux_mqtt_sessions_delete AFTER DELETE ON "mqtt_sessions" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_id" AS BLOB)),0)+coalesce(length(CAST(OLD."protocol" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='mqtt_sessions';
END;
CREATE TRIGGER trg_aux_mqtt_sessions_update BEFORE UPDATE ON "mqtt_sessions" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='mqtt_sessions'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_id" AS BLOB)),0)+coalesce(length(CAST(NEW."protocol" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_id" AS BLOB)),0)+coalesce(length(CAST(OLD."protocol" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_mqtt_sessions_updated AFTER UPDATE ON "mqtt_sessions" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_id" AS BLOB)),0)+coalesce(length(CAST(NEW."protocol" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_id" AS BLOB)),0)+coalesce(length(CAST(OLD."protocol" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='mqtt_sessions';
END;

INSERT INTO auxiliary_budgets VALUES('connection_generations',100000,67108864);
INSERT INTO auxiliary_usage VALUES('connection_generations',0,0);
CREATE TRIGGER trg_aux_connection_generations_admit BEFORE INSERT ON "connection_generations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='connection_generations'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."negotiated_tls" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_connection_generations_insert AFTER INSERT ON "connection_generations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."negotiated_tls" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)) WHERE domain='connection_generations';
END;
CREATE TRIGGER trg_aux_connection_generations_delete AFTER DELETE ON "connection_generations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."transport" AS BLOB)),0)+coalesce(length(CAST(OLD."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."negotiated_tls" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='connection_generations';
END;
CREATE TRIGGER trg_aux_connection_generations_update BEFORE UPDATE ON "connection_generations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='connection_generations'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."negotiated_tls" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."transport" AS BLOB)),0)+coalesce(length(CAST(OLD."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."negotiated_tls" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_connection_generations_updated AFTER UPDATE ON "connection_generations" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."negotiated_tls" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."transport" AS BLOB)),0)+coalesce(length(CAST(OLD."mqtt_version" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."negotiated_tls" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='connection_generations';
END;

INSERT INTO auxiliary_budgets VALUES('subscription_intents',100000,67108864);
INSERT INTO auxiliary_usage VALUES('subscription_intents',0,0);
CREATE TRIGGER trg_aux_subscription_intents_admit BEFORE INSERT ON "subscription_intents" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_intents'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_intents_insert AFTER INSERT ON "subscription_intents" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0)) WHERE domain='subscription_intents';
END;
CREATE TRIGGER trg_aux_subscription_intents_delete AFTER DELETE ON "subscription_intents" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."subscription_id" AS BLOB)),0)+coalesce(length(CAST(OLD."filter" AS BLOB)),0)) WHERE domain='subscription_intents';
END;
CREATE TRIGGER trg_aux_subscription_intents_update BEFORE UPDATE ON "subscription_intents" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_intents'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."subscription_id" AS BLOB)),0)+coalesce(length(CAST(OLD."filter" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_intents_updated AFTER UPDATE ON "subscription_intents" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."subscription_id" AS BLOB)),0)+coalesce(length(CAST(OLD."filter" AS BLOB)),0)) WHERE domain='subscription_intents';
END;

INSERT INTO auxiliary_budgets VALUES('subscription_batches',100000,67108864);
INSERT INTO auxiliary_usage VALUES('subscription_batches',0,0);
CREATE TRIGGER trg_aux_subscription_batches_admit BEFORE INSERT ON "subscription_batches" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_batches'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."batch_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."action" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_batches_insert AFTER INSERT ON "subscription_batches" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."batch_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."action" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='subscription_batches';
END;
CREATE TRIGGER trg_aux_subscription_batches_delete AFTER DELETE ON "subscription_batches" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."batch_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."action" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='subscription_batches';
END;
CREATE TRIGGER trg_aux_subscription_batches_update BEFORE UPDATE ON "subscription_batches" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_batches'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."batch_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."action" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."batch_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."action" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_batches_updated AFTER UPDATE ON "subscription_batches" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."batch_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."action" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."batch_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."action" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='subscription_batches';
END;

INSERT INTO auxiliary_budgets VALUES('subscription_batch_items',200000,134217728);
INSERT INTO auxiliary_usage VALUES('subscription_batch_items',0,0);
CREATE TRIGGER trg_aux_subscription_batch_items_admit BEFORE INSERT ON "subscription_batch_items" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_batch_items'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."batch_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter_snapshot" AS BLOB)),0)+coalesce(length(CAST(NEW."options_json" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_batch_items_insert AFTER INSERT ON "subscription_batch_items" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."batch_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter_snapshot" AS BLOB)),0)+coalesce(length(CAST(NEW."options_json" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='subscription_batch_items';
END;
CREATE TRIGGER trg_aux_subscription_batch_items_delete AFTER DELETE ON "subscription_batch_items" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."batch_id" AS BLOB)),0)+coalesce(length(CAST(OLD."subscription_id" AS BLOB)),0)+coalesce(length(CAST(OLD."filter_snapshot" AS BLOB)),0)+coalesce(length(CAST(OLD."options_json" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='subscription_batch_items';
END;
CREATE TRIGGER trg_aux_subscription_batch_items_update BEFORE UPDATE ON "subscription_batch_items" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_batch_items'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."batch_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter_snapshot" AS BLOB)),0)+coalesce(length(CAST(NEW."options_json" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."batch_id" AS BLOB)),0)+coalesce(length(CAST(OLD."subscription_id" AS BLOB)),0)+coalesce(length(CAST(OLD."filter_snapshot" AS BLOB)),0)+coalesce(length(CAST(OLD."options_json" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_batch_items_updated AFTER UPDATE ON "subscription_batch_items" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."batch_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter_snapshot" AS BLOB)),0)+coalesce(length(CAST(NEW."options_json" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."batch_id" AS BLOB)),0)+coalesce(length(CAST(OLD."subscription_id" AS BLOB)),0)+coalesce(length(CAST(OLD."filter_snapshot" AS BLOB)),0)+coalesce(length(CAST(OLD."options_json" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='subscription_batch_items';
END;

INSERT INTO auxiliary_budgets VALUES('subscription_effective',100000,67108864);
INSERT INTO auxiliary_usage VALUES('subscription_effective',0,0);
CREATE TRIGGER trg_aux_subscription_effective_admit BEFORE INSERT ON "subscription_effective" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_effective'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ack_generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_effective_insert AFTER INSERT ON "subscription_effective" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ack_generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='subscription_effective';
END;
CREATE TRIGGER trg_aux_subscription_effective_delete AFTER DELETE ON "subscription_effective" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."subscription_id" AS BLOB)),0)+coalesce(length(CAST(OLD."ack_generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='subscription_effective';
END;
CREATE TRIGGER trg_aux_subscription_effective_update BEFORE UPDATE ON "subscription_effective" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_effective'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ack_generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."subscription_id" AS BLOB)),0)+coalesce(length(CAST(OLD."ack_generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_effective_updated AFTER UPDATE ON "subscription_effective" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."session_id" AS BLOB)),0)+coalesce(length(CAST(NEW."subscription_id" AS BLOB)),0)+coalesce(length(CAST(NEW."ack_generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."session_id" AS BLOB)),0)+coalesce(length(CAST(OLD."subscription_id" AS BLOB)),0)+coalesce(length(CAST(OLD."ack_generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='subscription_effective';
END;

INSERT INTO auxiliary_budgets VALUES('subscription_presets',10000,16777216);
INSERT INTO auxiliary_usage VALUES('subscription_presets',0,0);
CREATE TRIGGER trg_aux_subscription_presets_admit BEFORE INSERT ON "subscription_presets" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_presets'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."preset_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_presets_insert AFTER INSERT ON "subscription_presets" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."preset_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)) WHERE domain='subscription_presets';
END;
CREATE TRIGGER trg_aux_subscription_presets_delete AFTER DELETE ON "subscription_presets" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."preset_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)) WHERE domain='subscription_presets';
END;
CREATE TRIGGER trg_aux_subscription_presets_update BEFORE UPDATE ON "subscription_presets" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_presets'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."preset_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."preset_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_presets_updated AFTER UPDATE ON "subscription_presets" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."preset_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."preset_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)) WHERE domain='subscription_presets';
END;

INSERT INTO auxiliary_budgets VALUES('subscription_preset_items',100000,67108864);
INSERT INTO auxiliary_usage VALUES('subscription_preset_items',0,0);
CREATE TRIGGER trg_aux_subscription_preset_items_admit BEFORE INSERT ON "subscription_preset_items" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_preset_items'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."preset_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0)+coalesce(length(CAST(NEW."options_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_preset_items_insert AFTER INSERT ON "subscription_preset_items" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."preset_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0)+coalesce(length(CAST(NEW."options_json" AS BLOB)),0)) WHERE domain='subscription_preset_items';
END;
CREATE TRIGGER trg_aux_subscription_preset_items_delete AFTER DELETE ON "subscription_preset_items" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."preset_id" AS BLOB)),0)+coalesce(length(CAST(OLD."filter" AS BLOB)),0)+coalesce(length(CAST(OLD."options_json" AS BLOB)),0)) WHERE domain='subscription_preset_items';
END;
CREATE TRIGGER trg_aux_subscription_preset_items_update BEFORE UPDATE ON "subscription_preset_items" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='subscription_preset_items'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."preset_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0)+coalesce(length(CAST(NEW."options_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."preset_id" AS BLOB)),0)+coalesce(length(CAST(OLD."filter" AS BLOB)),0)+coalesce(length(CAST(OLD."options_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_subscription_preset_items_updated AFTER UPDATE ON "subscription_preset_items" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."preset_id" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0)+coalesce(length(CAST(NEW."options_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."preset_id" AS BLOB)),0)+coalesce(length(CAST(OLD."filter" AS BLOB)),0)+coalesce(length(CAST(OLD."options_json" AS BLOB)),0)) WHERE domain='subscription_preset_items';
END;

INSERT INTO auxiliary_budgets VALUES('publish_operations',100000,268435456);
INSERT INTO auxiliary_usage VALUES('publish_operations',0,0);
CREATE TRIGGER trg_aux_publish_operations_admit BEFORE INSERT ON "publish_operations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='publish_operations'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."request_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_publish_operations_insert AFTER INSERT ON "publish_operations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."request_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)) WHERE domain='publish_operations';
END;
CREATE TRIGGER trg_aux_publish_operations_delete AFTER DELETE ON "publish_operations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."operation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."request_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='publish_operations';
END;
CREATE TRIGGER trg_aux_publish_operations_update BEFORE UPDATE ON "publish_operations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='publish_operations'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."request_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."operation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."request_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_publish_operations_updated AFTER UPDATE ON "publish_operations" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."request_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."operation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."request_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='publish_operations';
END;

INSERT INTO auxiliary_budgets VALUES('publish_outcomes',400000,134217728);
INSERT INTO auxiliary_usage VALUES('publish_outcomes',0,0);
CREATE TRIGGER trg_aux_publish_outcomes_admit BEFORE INSERT ON "publish_outcomes" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='publish_outcomes'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_publish_outcomes_insert AFTER INSERT ON "publish_outcomes" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)) WHERE domain='publish_outcomes';
END;
CREATE TRIGGER trg_aux_publish_outcomes_delete AFTER DELETE ON "publish_outcomes" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."operation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='publish_outcomes';
END;
CREATE TRIGGER trg_aux_publish_outcomes_update BEFORE UPDATE ON "publish_outcomes" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='publish_outcomes'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."operation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_publish_outcomes_updated AFTER UPDATE ON "publish_outcomes" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."operation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='publish_outcomes';
END;

INSERT INTO auxiliary_budgets VALUES('publish_templates',10000,134217728);
INSERT INTO auxiliary_usage VALUES('publish_templates',0,0);
CREATE TRIGGER trg_aux_publish_templates_admit BEFORE INSERT ON "publish_templates" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='publish_templates'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."template_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."encoding" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_publish_templates_insert AFTER INSERT ON "publish_templates" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."template_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."encoding" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)) WHERE domain='publish_templates';
END;
CREATE TRIGGER trg_aux_publish_templates_delete AFTER DELETE ON "publish_templates" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."template_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."encoding" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)) WHERE domain='publish_templates';
END;
CREATE TRIGGER trg_aux_publish_templates_update BEFORE UPDATE ON "publish_templates" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='publish_templates'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."template_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."encoding" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."template_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."encoding" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_publish_templates_updated AFTER UPDATE ON "publish_templates" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."template_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."encoding" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."template_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."encoding" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)) WHERE domain='publish_templates';
END;

INSERT INTO auxiliary_budgets VALUES('publish_drafts',10000,134217728);
INSERT INTO auxiliary_usage VALUES('publish_drafts',0,0);
CREATE TRIGGER trg_aux_publish_drafts_admit BEFORE INSERT ON "publish_drafts" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='publish_drafts'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."draft_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_publish_drafts_insert AFTER INSERT ON "publish_drafts" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."draft_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)) WHERE domain='publish_drafts';
END;
CREATE TRIGGER trg_aux_publish_drafts_delete AFTER DELETE ON "publish_drafts" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."workspace_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."draft_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)) WHERE domain='publish_drafts';
END;
CREATE TRIGGER trg_aux_publish_drafts_update BEFORE UPDATE ON "publish_drafts" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='publish_drafts'
 AND (128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."draft_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."workspace_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."draft_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_publish_drafts_updated AFTER UPDATE ON "publish_drafts" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."draft_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."workspace_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."draft_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)) WHERE domain='publish_drafts';
END;

INSERT INTO auxiliary_budgets VALUES('topic_nodes',50000,67108864);
INSERT INTO auxiliary_usage VALUES('topic_nodes',0,0);
CREATE TRIGGER trg_aux_topic_nodes_admit BEFORE INSERT ON "topic_nodes" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='topic_nodes'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0)+coalesce(length(CAST(NEW."parent_path" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_topic_nodes_insert AFTER INSERT ON "topic_nodes" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0)+coalesce(length(CAST(NEW."parent_path" AS BLOB)),0)) WHERE domain='topic_nodes';
END;
CREATE TRIGGER trg_aux_topic_nodes_delete AFTER DELETE ON "topic_nodes" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_path" AS BLOB)),0)+coalesce(length(CAST(OLD."parent_path" AS BLOB)),0)) WHERE domain='topic_nodes';
END;
CREATE TRIGGER trg_aux_topic_nodes_update BEFORE UPDATE ON "topic_nodes" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='topic_nodes'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0)+coalesce(length(CAST(NEW."parent_path" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_path" AS BLOB)),0)+coalesce(length(CAST(OLD."parent_path" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_topic_nodes_updated AFTER UPDATE ON "topic_nodes" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0)+coalesce(length(CAST(NEW."parent_path" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_path" AS BLOB)),0)+coalesce(length(CAST(OLD."parent_path" AS BLOB)),0)) WHERE domain='topic_nodes';
END;

INSERT INTO auxiliary_budgets VALUES('topic_pins',10000,16777216);
INSERT INTO auxiliary_usage VALUES('topic_pins',0,0);
CREATE TRIGGER trg_aux_topic_pins_admit BEFORE INSERT ON "topic_pins" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='topic_pins'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0)+coalesce(length(CAST(NEW."kind" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_topic_pins_insert AFTER INSERT ON "topic_pins" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0)+coalesce(length(CAST(NEW."kind" AS BLOB)),0)) WHERE domain='topic_pins';
END;
CREATE TRIGGER trg_aux_topic_pins_delete AFTER DELETE ON "topic_pins" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_path" AS BLOB)),0)+coalesce(length(CAST(OLD."kind" AS BLOB)),0)) WHERE domain='topic_pins';
END;
CREATE TRIGGER trg_aux_topic_pins_update BEFORE UPDATE ON "topic_pins" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='topic_pins'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0)+coalesce(length(CAST(NEW."kind" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_path" AS BLOB)),0)+coalesce(length(CAST(OLD."kind" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_topic_pins_updated AFTER UPDATE ON "topic_pins" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0)+coalesce(length(CAST(NEW."kind" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_path" AS BLOB)),0)+coalesce(length(CAST(OLD."kind" AS BLOB)),0)) WHERE domain='topic_pins';
END;

INSERT INTO auxiliary_budgets VALUES('topic_activity_buckets',200000,67108864);
INSERT INTO auxiliary_usage VALUES('topic_activity_buckets',0,0);
CREATE TRIGGER trg_aux_topic_activity_buckets_admit BEFORE INSERT ON "topic_activity_buckets" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='topic_activity_buckets'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_topic_activity_buckets_insert AFTER INSERT ON "topic_activity_buckets" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0)) WHERE domain='topic_activity_buckets';
END;
CREATE TRIGGER trg_aux_topic_activity_buckets_delete AFTER DELETE ON "topic_activity_buckets" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_path" AS BLOB)),0)) WHERE domain='topic_activity_buckets';
END;
CREATE TRIGGER trg_aux_topic_activity_buckets_update BEFORE UPDATE ON "topic_activity_buckets" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='topic_activity_buckets'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_path" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_topic_activity_buckets_updated AFTER UPDATE ON "topic_activity_buckets" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_path" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_path" AS BLOB)),0)) WHERE domain='topic_activity_buckets';
END;

INSERT INTO auxiliary_budgets VALUES('history_clear_operations',10000,16777216);
INSERT INTO auxiliary_usage VALUES('history_clear_operations',0,0);
CREATE TRIGGER trg_aux_history_clear_operations_admit BEFORE INSERT ON "history_clear_operations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='history_clear_operations'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."clear_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_history_clear_operations_insert AFTER INSERT ON "history_clear_operations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."clear_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='history_clear_operations';
END;
CREATE TRIGGER trg_aux_history_clear_operations_delete AFTER DELETE ON "history_clear_operations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."clear_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='history_clear_operations';
END;
CREATE TRIGGER trg_aux_history_clear_operations_update BEFORE UPDATE ON "history_clear_operations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='history_clear_operations'
 AND (128+coalesce(length(CAST(NEW."clear_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."clear_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_history_clear_operations_updated AFTER UPDATE ON "history_clear_operations" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."clear_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."clear_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='history_clear_operations';
END;

INSERT INTO auxiliary_budgets VALUES('history_gaps',100000,33554432);
INSERT INTO auxiliary_usage VALUES('history_gaps',0,0);
CREATE TRIGGER trg_aux_history_gaps_admit BEFORE INSERT ON "history_gaps" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='history_gaps'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."consumer" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_history_gaps_insert AFTER INSERT ON "history_gaps" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."consumer" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)) WHERE domain='history_gaps';
END;
CREATE TRIGGER trg_aux_history_gaps_delete AFTER DELETE ON "history_gaps" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."consumer" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='history_gaps';
END;
CREATE TRIGGER trg_aux_history_gaps_update BEFORE UPDATE ON "history_gaps" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='history_gaps'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."consumer" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."consumer" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_history_gaps_updated AFTER UPDATE ON "history_gaps" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."generation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."consumer" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."generation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."consumer" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='history_gaps';
END;

INSERT INTO auxiliary_budgets VALUES('payload_schemas',10000,67108864);
INSERT INTO auxiliary_usage VALUES('payload_schemas',0,0);
CREATE TRIGGER trg_aux_payload_schemas_admit BEFORE INSERT ON "payload_schemas" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='payload_schemas'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."schema_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."dialect" AS BLOB)),0)+coalesce(length(CAST(NEW."schema_json" AS BLOB)),0)+coalesce(length(CAST(NEW."origin" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_payload_schemas_insert AFTER INSERT ON "payload_schemas" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."schema_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."dialect" AS BLOB)),0)+coalesce(length(CAST(NEW."schema_json" AS BLOB)),0)+coalesce(length(CAST(NEW."origin" AS BLOB)),0)) WHERE domain='payload_schemas';
END;
CREATE TRIGGER trg_aux_payload_schemas_delete AFTER DELETE ON "payload_schemas" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."schema_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."dialect" AS BLOB)),0)+coalesce(length(CAST(OLD."schema_json" AS BLOB)),0)+coalesce(length(CAST(OLD."origin" AS BLOB)),0)) WHERE domain='payload_schemas';
END;
CREATE TRIGGER trg_aux_payload_schemas_update BEFORE UPDATE ON "payload_schemas" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='payload_schemas'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."schema_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."dialect" AS BLOB)),0)+coalesce(length(CAST(NEW."schema_json" AS BLOB)),0)+coalesce(length(CAST(NEW."origin" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."schema_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."dialect" AS BLOB)),0)+coalesce(length(CAST(OLD."schema_json" AS BLOB)),0)+coalesce(length(CAST(OLD."origin" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_payload_schemas_updated AFTER UPDATE ON "payload_schemas" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."schema_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."dialect" AS BLOB)),0)+coalesce(length(CAST(NEW."schema_json" AS BLOB)),0)+coalesce(length(CAST(NEW."origin" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."schema_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."dialect" AS BLOB)),0)+coalesce(length(CAST(OLD."schema_json" AS BLOB)),0)+coalesce(length(CAST(OLD."origin" AS BLOB)),0)) WHERE domain='payload_schemas';
END;

INSERT INTO auxiliary_budgets VALUES('saved_searches',10000,67108864);
INSERT INTO auxiliary_usage VALUES('saved_searches',0,0);
CREATE TRIGGER trg_aux_saved_searches_admit BEFORE INSERT ON "saved_searches" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='saved_searches'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."search_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."query_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_saved_searches_insert AFTER INSERT ON "saved_searches" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."search_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."query_json" AS BLOB)),0)) WHERE domain='saved_searches';
END;
CREATE TRIGGER trg_aux_saved_searches_delete AFTER DELETE ON "saved_searches" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."search_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."query_json" AS BLOB)),0)) WHERE domain='saved_searches';
END;
CREATE TRIGGER trg_aux_saved_searches_update BEFORE UPDATE ON "saved_searches" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='saved_searches'
 AND (128+coalesce(length(CAST(NEW."search_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."query_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."search_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."query_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_saved_searches_updated AFTER UPDATE ON "saved_searches" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."search_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."query_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."search_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."query_json" AS BLOB)),0)) WHERE domain='saved_searches';
END;

INSERT INTO auxiliary_budgets VALUES('saved_search_profiles',100000,33554432);
INSERT INTO auxiliary_usage VALUES('saved_search_profiles',0,0);
CREATE TRIGGER trg_aux_saved_search_profiles_admit BEFORE INSERT ON "saved_search_profiles" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='saved_search_profiles'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."search_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_saved_search_profiles_insert AFTER INSERT ON "saved_search_profiles" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."search_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)) WHERE domain='saved_search_profiles';
END;
CREATE TRIGGER trg_aux_saved_search_profiles_delete AFTER DELETE ON "saved_search_profiles" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."search_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)) WHERE domain='saved_search_profiles';
END;
CREATE TRIGGER trg_aux_saved_search_profiles_update BEFORE UPDATE ON "saved_search_profiles" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='saved_search_profiles'
 AND (128+coalesce(length(CAST(NEW."search_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."search_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_saved_search_profiles_updated AFTER UPDATE ON "saved_search_profiles" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."search_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."search_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)) WHERE domain='saved_search_profiles';
END;

INSERT INTO auxiliary_budgets VALUES('workspaces',1000,16777216);
INSERT INTO auxiliary_usage VALUES('workspaces',0,0);
CREATE TRIGGER trg_aux_workspaces_admit BEFORE INSERT ON "workspaces" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='workspaces'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."view_state_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_workspaces_insert AFTER INSERT ON "workspaces" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."view_state_json" AS BLOB)),0)) WHERE domain='workspaces';
END;
CREATE TRIGGER trg_aux_workspaces_delete AFTER DELETE ON "workspaces" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."workspace_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."view_state_json" AS BLOB)),0)) WHERE domain='workspaces';
END;
CREATE TRIGGER trg_aux_workspaces_update BEFORE UPDATE ON "workspaces" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='workspaces'
 AND (128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."view_state_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."workspace_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."view_state_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_workspaces_updated AFTER UPDATE ON "workspaces" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."view_state_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."workspace_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."view_state_json" AS BLOB)),0)) WHERE domain='workspaces';
END;

INSERT INTO auxiliary_budgets VALUES('workspace_profiles',10000,16777216);
INSERT INTO auxiliary_usage VALUES('workspace_profiles',0,0);
CREATE TRIGGER trg_aux_workspace_profiles_admit BEFORE INSERT ON "workspace_profiles" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='workspace_profiles'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_workspace_profiles_insert AFTER INSERT ON "workspace_profiles" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)) WHERE domain='workspace_profiles';
END;
CREATE TRIGGER trg_aux_workspace_profiles_delete AFTER DELETE ON "workspace_profiles" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."workspace_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)) WHERE domain='workspace_profiles';
END;
CREATE TRIGGER trg_aux_workspace_profiles_update BEFORE UPDATE ON "workspace_profiles" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='workspace_profiles'
 AND (128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."workspace_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_workspace_profiles_updated AFTER UPDATE ON "workspace_profiles" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."workspace_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."workspace_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)) WHERE domain='workspace_profiles';
END;

INSERT INTO auxiliary_budgets VALUES('keyboard_shortcuts',1000,4194304);
INSERT INTO auxiliary_usage VALUES('keyboard_shortcuts',0,0);
CREATE TRIGGER trg_aux_keyboard_shortcuts_admit BEFORE INSERT ON "keyboard_shortcuts" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='keyboard_shortcuts'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."command_key" AS BLOB)),0)+coalesce(length(CAST(NEW."normalized_chord" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_keyboard_shortcuts_insert AFTER INSERT ON "keyboard_shortcuts" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."command_key" AS BLOB)),0)+coalesce(length(CAST(NEW."normalized_chord" AS BLOB)),0)) WHERE domain='keyboard_shortcuts';
END;
CREATE TRIGGER trg_aux_keyboard_shortcuts_delete AFTER DELETE ON "keyboard_shortcuts" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."command_key" AS BLOB)),0)+coalesce(length(CAST(OLD."normalized_chord" AS BLOB)),0)) WHERE domain='keyboard_shortcuts';
END;
CREATE TRIGGER trg_aux_keyboard_shortcuts_update BEFORE UPDATE ON "keyboard_shortcuts" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='keyboard_shortcuts'
 AND (128+coalesce(length(CAST(NEW."command_key" AS BLOB)),0)+coalesce(length(CAST(NEW."normalized_chord" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."command_key" AS BLOB)),0)+coalesce(length(CAST(OLD."normalized_chord" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_keyboard_shortcuts_updated AFTER UPDATE ON "keyboard_shortcuts" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."command_key" AS BLOB)),0)+coalesce(length(CAST(NEW."normalized_chord" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."command_key" AS BLOB)),0)+coalesce(length(CAST(OLD."normalized_chord" AS BLOB)),0)) WHERE domain='keyboard_shortcuts';
END;

INSERT INTO auxiliary_budgets VALUES('app_settings',1000,16777216);
INSERT INTO auxiliary_usage VALUES('app_settings',0,0);
CREATE TRIGGER trg_aux_app_settings_admit BEFORE INSERT ON "app_settings" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='app_settings'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."setting_key" AS BLOB)),0)+coalesce(length(CAST(NEW."value_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_app_settings_insert AFTER INSERT ON "app_settings" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."setting_key" AS BLOB)),0)+coalesce(length(CAST(NEW."value_json" AS BLOB)),0)) WHERE domain='app_settings';
END;
CREATE TRIGGER trg_aux_app_settings_delete AFTER DELETE ON "app_settings" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."setting_key" AS BLOB)),0)+coalesce(length(CAST(OLD."value_json" AS BLOB)),0)) WHERE domain='app_settings';
END;
CREATE TRIGGER trg_aux_app_settings_update BEFORE UPDATE ON "app_settings" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='app_settings'
 AND (128+coalesce(length(CAST(NEW."setting_key" AS BLOB)),0)+coalesce(length(CAST(NEW."value_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."setting_key" AS BLOB)),0)+coalesce(length(CAST(OLD."value_json" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_app_settings_updated AFTER UPDATE ON "app_settings" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."setting_key" AS BLOB)),0)+coalesce(length(CAST(NEW."value_json" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."setting_key" AS BLOB)),0)+coalesce(length(CAST(OLD."value_json" AS BLOB)),0)) WHERE domain='app_settings';
END;

INSERT INTO auxiliary_budgets VALUES('export_operations',10000,33554432);
INSERT INTO auxiliary_usage VALUES('export_operations',0,0);
CREATE TRIGGER trg_aux_export_operations_admit BEFORE INSERT ON "export_operations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_operations'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."kind" AS BLOB)),0)+coalesce(length(CAST(NEW."format" AS BLOB)),0)+coalesce(length(CAST(NEW."filter_json" AS BLOB)),0)+coalesce(length(CAST(NEW."transform_json" AS BLOB)),0)+coalesce(length(CAST(NEW."destination_hint" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_export_operations_insert AFTER INSERT ON "export_operations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."kind" AS BLOB)),0)+coalesce(length(CAST(NEW."format" AS BLOB)),0)+coalesce(length(CAST(NEW."filter_json" AS BLOB)),0)+coalesce(length(CAST(NEW."transform_json" AS BLOB)),0)+coalesce(length(CAST(NEW."destination_hint" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='export_operations';
END;
CREATE TRIGGER trg_aux_export_operations_delete AFTER DELETE ON "export_operations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."kind" AS BLOB)),0)+coalesce(length(CAST(OLD."format" AS BLOB)),0)+coalesce(length(CAST(OLD."filter_json" AS BLOB)),0)+coalesce(length(CAST(OLD."transform_json" AS BLOB)),0)+coalesce(length(CAST(OLD."destination_hint" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='export_operations';
END;
CREATE TRIGGER trg_aux_export_operations_update BEFORE UPDATE ON "export_operations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_operations'
 AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."kind" AS BLOB)),0)+coalesce(length(CAST(NEW."format" AS BLOB)),0)+coalesce(length(CAST(NEW."filter_json" AS BLOB)),0)+coalesce(length(CAST(NEW."transform_json" AS BLOB)),0)+coalesce(length(CAST(NEW."destination_hint" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."kind" AS BLOB)),0)+coalesce(length(CAST(OLD."format" AS BLOB)),0)+coalesce(length(CAST(OLD."filter_json" AS BLOB)),0)+coalesce(length(CAST(OLD."transform_json" AS BLOB)),0)+coalesce(length(CAST(OLD."destination_hint" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_export_operations_updated AFTER UPDATE ON "export_operations" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."kind" AS BLOB)),0)+coalesce(length(CAST(NEW."format" AS BLOB)),0)+coalesce(length(CAST(NEW."filter_json" AS BLOB)),0)+coalesce(length(CAST(NEW."transform_json" AS BLOB)),0)+coalesce(length(CAST(NEW."destination_hint" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."kind" AS BLOB)),0)+coalesce(length(CAST(OLD."format" AS BLOB)),0)+coalesce(length(CAST(OLD."filter_json" AS BLOB)),0)+coalesce(length(CAST(OLD."transform_json" AS BLOB)),0)+coalesce(length(CAST(OLD."destination_hint" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='export_operations';
END;

INSERT INTO auxiliary_budgets VALUES('export_profiles',100000,33554432);
INSERT INTO auxiliary_usage VALUES('export_profiles',0,0);
CREATE TRIGGER trg_aux_export_profiles_admit BEFORE INSERT ON "export_profiles" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_profiles'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_export_profiles_insert AFTER INSERT ON "export_profiles" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)) WHERE domain='export_profiles';
END;
CREATE TRIGGER trg_aux_export_profiles_delete AFTER DELETE ON "export_profiles" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)) WHERE domain='export_profiles';
END;
CREATE TRIGGER trg_aux_export_profiles_update BEFORE UPDATE ON "export_profiles" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_profiles'
 AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_export_profiles_updated AFTER UPDATE ON "export_profiles" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)) WHERE domain='export_profiles';
END;

INSERT INTO auxiliary_budgets VALUES('export_manifest_items',200000,67108864);
INSERT INTO auxiliary_usage VALUES('export_manifest_items',0,0);
CREATE TRIGGER trg_aux_export_manifest_items_admit BEFORE INSERT ON "export_manifest_items" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_manifest_items'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."message_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_export_manifest_items_insert AFTER INSERT ON "export_manifest_items" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."message_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='export_manifest_items';
END;
CREATE TRIGGER trg_aux_export_manifest_items_delete AFTER DELETE ON "export_manifest_items" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."message_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='export_manifest_items';
END;
CREATE TRIGGER trg_aux_export_manifest_items_update BEFORE UPDATE ON "export_manifest_items" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_manifest_items'
 AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."message_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."message_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_export_manifest_items_updated AFTER UPDATE ON "export_manifest_items" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."message_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."message_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='export_manifest_items';
END;

INSERT INTO auxiliary_budgets VALUES('export_segments',100000,33554432);
INSERT INTO auxiliary_usage VALUES('export_segments',0,0);
CREATE TRIGGER trg_aux_export_segments_admit BEFORE INSERT ON "export_segments" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_segments'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."file_identity" AS BLOB)),0)+coalesce(length(CAST(NEW."relative_name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."digest_sha256" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_export_segments_insert AFTER INSERT ON "export_segments" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."file_identity" AS BLOB)),0)+coalesce(length(CAST(NEW."relative_name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."digest_sha256" AS BLOB)),0)) WHERE domain='export_segments';
END;
CREATE TRIGGER trg_aux_export_segments_delete AFTER DELETE ON "export_segments" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."file_identity" AS BLOB)),0)+coalesce(length(CAST(OLD."relative_name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."digest_sha256" AS BLOB)),0)) WHERE domain='export_segments';
END;
CREATE TRIGGER trg_aux_export_segments_update BEFORE UPDATE ON "export_segments" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_segments'
 AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."file_identity" AS BLOB)),0)+coalesce(length(CAST(NEW."relative_name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."digest_sha256" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."file_identity" AS BLOB)),0)+coalesce(length(CAST(OLD."relative_name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."digest_sha256" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_export_segments_updated AFTER UPDATE ON "export_segments" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)+coalesce(length(CAST(NEW."file_identity" AS BLOB)),0)+coalesce(length(CAST(NEW."relative_name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."digest_sha256" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)+coalesce(length(CAST(OLD."file_identity" AS BLOB)),0)+coalesce(length(CAST(OLD."relative_name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."digest_sha256" AS BLOB)),0)) WHERE domain='export_segments';
END;

INSERT INTO auxiliary_budgets VALUES('export_checkpoints',200000,67108864);
INSERT INTO auxiliary_usage VALUES('export_checkpoints',0,0);
CREATE TRIGGER trg_aux_export_checkpoints_admit BEFORE INSERT ON "export_checkpoints" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_checkpoints'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_export_checkpoints_insert AFTER INSERT ON "export_checkpoints" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0)) WHERE domain='export_checkpoints';
END;
CREATE TRIGGER trg_aux_export_checkpoints_delete AFTER DELETE ON "export_checkpoints" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)) WHERE domain='export_checkpoints';
END;
CREATE TRIGGER trg_aux_export_checkpoints_update BEFORE UPDATE ON "export_checkpoints" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='export_checkpoints'
 AND (128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_export_checkpoints_updated AFTER UPDATE ON "export_checkpoints" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."export_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."export_id" AS BLOB)),0)) WHERE domain='export_checkpoints';
END;

INSERT INTO auxiliary_budgets VALUES('command_receipts',100000,33554432);
INSERT INTO auxiliary_usage VALUES('command_receipts',0,0);
CREATE TRIGGER trg_aux_command_receipts_admit BEFORE INSERT ON "command_receipts" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='command_receipts'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."request_id" AS BLOB)),0)+coalesce(length(CAST(NEW."command_kind" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."body_sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."outcome_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_command_receipts_insert AFTER INSERT ON "command_receipts" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."request_id" AS BLOB)),0)+coalesce(length(CAST(NEW."command_kind" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."body_sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."outcome_code" AS BLOB)),0)) WHERE domain='command_receipts';
END;
CREATE TRIGGER trg_aux_command_receipts_delete AFTER DELETE ON "command_receipts" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."request_id" AS BLOB)),0)+coalesce(length(CAST(OLD."command_kind" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."body_sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."outcome_code" AS BLOB)),0)) WHERE domain='command_receipts';
END;
CREATE TRIGGER trg_aux_command_receipts_update BEFORE UPDATE ON "command_receipts" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='command_receipts'
 AND (128+coalesce(length(CAST(NEW."request_id" AS BLOB)),0)+coalesce(length(CAST(NEW."command_kind" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."body_sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."outcome_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."request_id" AS BLOB)),0)+coalesce(length(CAST(OLD."command_kind" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."body_sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."outcome_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_command_receipts_updated AFTER UPDATE ON "command_receipts" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."request_id" AS BLOB)),0)+coalesce(length(CAST(NEW."command_kind" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."body_sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."outcome_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."request_id" AS BLOB)),0)+coalesce(length(CAST(OLD."command_kind" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."body_sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."outcome_code" AS BLOB)),0)) WHERE domain='command_receipts';
END;

INSERT INTO auxiliary_budgets VALUES('diagnostic_events',200000,52428800);
INSERT INTO auxiliary_usage VALUES('diagnostic_events',0,0);
CREATE TRIGGER trg_aux_diagnostic_events_admit BEFORE INSERT ON "diagnostic_events" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='diagnostic_events'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_ref" AS BLOB)),0)+coalesce(length(CAST(NEW."category" AS BLOB)),0)+coalesce(length(CAST(NEW."severity" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_diagnostic_events_insert AFTER INSERT ON "diagnostic_events" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_ref" AS BLOB)),0)+coalesce(length(CAST(NEW."category" AS BLOB)),0)+coalesce(length(CAST(NEW."severity" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)) WHERE domain='diagnostic_events';
END;
CREATE TRIGGER trg_aux_diagnostic_events_delete AFTER DELETE ON "diagnostic_events" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."operation_ref" AS BLOB)),0)+coalesce(length(CAST(OLD."category" AS BLOB)),0)+coalesce(length(CAST(OLD."severity" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='diagnostic_events';
END;
CREATE TRIGGER trg_aux_diagnostic_events_update BEFORE UPDATE ON "diagnostic_events" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='diagnostic_events'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_ref" AS BLOB)),0)+coalesce(length(CAST(NEW."category" AS BLOB)),0)+coalesce(length(CAST(NEW."severity" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."operation_ref" AS BLOB)),0)+coalesce(length(CAST(OLD."category" AS BLOB)),0)+coalesce(length(CAST(OLD."severity" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_diagnostic_events_updated AFTER UPDATE ON "diagnostic_events" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."operation_ref" AS BLOB)),0)+coalesce(length(CAST(NEW."category" AS BLOB)),0)+coalesce(length(CAST(NEW."severity" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."operation_ref" AS BLOB)),0)+coalesce(length(CAST(OLD."category" AS BLOB)),0)+coalesce(length(CAST(OLD."severity" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='diagnostic_events';
END;

INSERT INTO auxiliary_budgets VALUES('metric_buckets',200000,67108864);
INSERT INTO auxiliary_usage VALUES('metric_buckets',0,0);
CREATE TRIGGER trg_aux_metric_buckets_admit BEFORE INSERT ON "metric_buckets" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='metric_buckets'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."metric_key" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_metric_buckets_insert AFTER INSERT ON "metric_buckets" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."metric_key" AS BLOB)),0)) WHERE domain='metric_buckets';
END;
CREATE TRIGGER trg_aux_metric_buckets_delete AFTER DELETE ON "metric_buckets" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."metric_key" AS BLOB)),0)) WHERE domain='metric_buckets';
END;
CREATE TRIGGER trg_aux_metric_buckets_update BEFORE UPDATE ON "metric_buckets" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='metric_buckets'
 AND (128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."metric_key" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."metric_key" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_metric_buckets_updated AFTER UPDATE ON "metric_buckets" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."metric_key" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."metric_key" AS BLOB)),0)) WHERE domain='metric_buckets';
END;

INSERT INTO auxiliary_budgets VALUES('recovery_incidents',10000,16777216);
INSERT INTO auxiliary_usage VALUES('recovery_incidents',0,0);
CREATE TRIGGER trg_aux_recovery_incidents_admit BEFORE INSERT ON "recovery_incidents" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='recovery_incidents'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."incident_id" AS BLOB)),0)+coalesce(length(CAST(NEW."category" AS BLOB)),0)+coalesce(length(CAST(NEW."safe_reference" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_recovery_incidents_insert AFTER INSERT ON "recovery_incidents" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."incident_id" AS BLOB)),0)+coalesce(length(CAST(NEW."category" AS BLOB)),0)+coalesce(length(CAST(NEW."safe_reference" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='recovery_incidents';
END;
CREATE TRIGGER trg_aux_recovery_incidents_delete AFTER DELETE ON "recovery_incidents" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."incident_id" AS BLOB)),0)+coalesce(length(CAST(OLD."category" AS BLOB)),0)+coalesce(length(CAST(OLD."safe_reference" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='recovery_incidents';
END;
CREATE TRIGGER trg_aux_recovery_incidents_update BEFORE UPDATE ON "recovery_incidents" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='recovery_incidents'
 AND (128+coalesce(length(CAST(NEW."incident_id" AS BLOB)),0)+coalesce(length(CAST(NEW."category" AS BLOB)),0)+coalesce(length(CAST(NEW."safe_reference" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."incident_id" AS BLOB)),0)+coalesce(length(CAST(OLD."category" AS BLOB)),0)+coalesce(length(CAST(OLD."safe_reference" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_recovery_incidents_updated AFTER UPDATE ON "recovery_incidents" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."incident_id" AS BLOB)),0)+coalesce(length(CAST(NEW."category" AS BLOB)),0)+coalesce(length(CAST(NEW."safe_reference" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."incident_id" AS BLOB)),0)+coalesce(length(CAST(OLD."category" AS BLOB)),0)+coalesce(length(CAST(OLD."safe_reference" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='recovery_incidents';
END;

INSERT INTO auxiliary_budgets VALUES('embedded_brokers',100,4194304);
INSERT INTO auxiliary_usage VALUES('embedded_brokers',0,0);
CREATE TRIGGER trg_aux_embedded_brokers_admit BEFORE INSERT ON "embedded_brokers" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='embedded_brokers'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_embedded_brokers_insert AFTER INSERT ON "embedded_brokers" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='embedded_brokers';
END;
CREATE TRIGGER trg_aux_embedded_brokers_delete AFTER DELETE ON "embedded_brokers" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='embedded_brokers';
END;
CREATE TRIGGER trg_aux_embedded_brokers_update BEFORE UPDATE ON "embedded_brokers" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='embedded_brokers'
 AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_embedded_brokers_updated AFTER UPDATE ON "embedded_brokers" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='embedded_brokers';
END;

INSERT INTO auxiliary_budgets VALUES('broker_server_identities',1000,33554432);
INSERT INTO auxiliary_usage VALUES('broker_server_identities',0,0);
CREATE TRIGGER trg_aux_broker_server_identities_admit BEFORE INSERT ON "broker_server_identities" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_server_identities'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."cert_chain_der_or_pem" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."private_key_vault_handle" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_server_identities_insert AFTER INSERT ON "broker_server_identities" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."cert_chain_der_or_pem" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."private_key_vault_handle" AS BLOB)),0)) WHERE domain='broker_server_identities';
END;
CREATE TRIGGER trg_aux_broker_server_identities_delete AFTER DELETE ON "broker_server_identities" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."cert_chain_der_or_pem" AS BLOB)),0)+coalesce(length(CAST(OLD."sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."private_key_vault_handle" AS BLOB)),0)) WHERE domain='broker_server_identities';
END;
CREATE TRIGGER trg_aux_broker_server_identities_update BEFORE UPDATE ON "broker_server_identities" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_server_identities'
 AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."cert_chain_der_or_pem" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."private_key_vault_handle" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."cert_chain_der_or_pem" AS BLOB)),0)+coalesce(length(CAST(OLD."sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."private_key_vault_handle" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_server_identities_updated AFTER UPDATE ON "broker_server_identities" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."cert_chain_der_or_pem" AS BLOB)),0)+coalesce(length(CAST(NEW."sha256" AS BLOB)),0)+coalesce(length(CAST(NEW."private_key_vault_handle" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."cert_chain_der_or_pem" AS BLOB)),0)+coalesce(length(CAST(OLD."sha256" AS BLOB)),0)+coalesce(length(CAST(OLD."private_key_vault_handle" AS BLOB)),0)) WHERE domain='broker_server_identities';
END;

INSERT INTO auxiliary_budgets VALUES('broker_listeners',1000,8388608);
INSERT INTO auxiliary_usage VALUES('broker_listeners',0,0);
CREATE TRIGGER trg_aux_broker_listeners_admit BEFORE INSERT ON "broker_listeners" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_listeners'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."listener_id" AS BLOB)),0)+coalesce(length(CAST(NEW."bind_host" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."auth_mode" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."remote_approval_ref" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_listeners_insert AFTER INSERT ON "broker_listeners" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."listener_id" AS BLOB)),0)+coalesce(length(CAST(NEW."bind_host" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."auth_mode" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."remote_approval_ref" AS BLOB)),0)) WHERE domain='broker_listeners';
END;
CREATE TRIGGER trg_aux_broker_listeners_delete AFTER DELETE ON "broker_listeners" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."listener_id" AS BLOB)),0)+coalesce(length(CAST(OLD."bind_host" AS BLOB)),0)+coalesce(length(CAST(OLD."transport" AS BLOB)),0)+coalesce(length(CAST(OLD."auth_mode" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."remote_approval_ref" AS BLOB)),0)) WHERE domain='broker_listeners';
END;
CREATE TRIGGER trg_aux_broker_listeners_update BEFORE UPDATE ON "broker_listeners" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_listeners'
 AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."listener_id" AS BLOB)),0)+coalesce(length(CAST(NEW."bind_host" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."auth_mode" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."remote_approval_ref" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."listener_id" AS BLOB)),0)+coalesce(length(CAST(OLD."bind_host" AS BLOB)),0)+coalesce(length(CAST(OLD."transport" AS BLOB)),0)+coalesce(length(CAST(OLD."auth_mode" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."remote_approval_ref" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_listeners_updated AFTER UPDATE ON "broker_listeners" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."listener_id" AS BLOB)),0)+coalesce(length(CAST(NEW."bind_host" AS BLOB)),0)+coalesce(length(CAST(NEW."transport" AS BLOB)),0)+coalesce(length(CAST(NEW."auth_mode" AS BLOB)),0)+coalesce(length(CAST(NEW."identity_id" AS BLOB)),0)+coalesce(length(CAST(NEW."remote_approval_ref" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."listener_id" AS BLOB)),0)+coalesce(length(CAST(OLD."bind_host" AS BLOB)),0)+coalesce(length(CAST(OLD."transport" AS BLOB)),0)+coalesce(length(CAST(OLD."auth_mode" AS BLOB)),0)+coalesce(length(CAST(OLD."identity_id" AS BLOB)),0)+coalesce(length(CAST(OLD."remote_approval_ref" AS BLOB)),0)) WHERE domain='broker_listeners';
END;

INSERT INTO auxiliary_budgets VALUES('broker_principals',10000,16777216);
INSERT INTO auxiliary_usage VALUES('broker_principals',0,0);
CREATE TRIGGER trg_aux_broker_principals_admit BEFORE INSERT ON "broker_principals" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_principals'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."username" AS BLOB)),0)+coalesce(length(CAST(NEW."auth_verifier_ref" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_principals_insert AFTER INSERT ON "broker_principals" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."username" AS BLOB)),0)+coalesce(length(CAST(NEW."auth_verifier_ref" AS BLOB)),0)) WHERE domain='broker_principals';
END;
CREATE TRIGGER trg_aux_broker_principals_delete AFTER DELETE ON "broker_principals" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."principal_id" AS BLOB)),0)+coalesce(length(CAST(OLD."username" AS BLOB)),0)+coalesce(length(CAST(OLD."auth_verifier_ref" AS BLOB)),0)) WHERE domain='broker_principals';
END;
CREATE TRIGGER trg_aux_broker_principals_update BEFORE UPDATE ON "broker_principals" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_principals'
 AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."username" AS BLOB)),0)+coalesce(length(CAST(NEW."auth_verifier_ref" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."principal_id" AS BLOB)),0)+coalesce(length(CAST(OLD."username" AS BLOB)),0)+coalesce(length(CAST(OLD."auth_verifier_ref" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_principals_updated AFTER UPDATE ON "broker_principals" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."username" AS BLOB)),0)+coalesce(length(CAST(NEW."auth_verifier_ref" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."principal_id" AS BLOB)),0)+coalesce(length(CAST(OLD."username" AS BLOB)),0)+coalesce(length(CAST(OLD."auth_verifier_ref" AS BLOB)),0)) WHERE domain='broker_principals';
END;

INSERT INTO auxiliary_budgets VALUES('broker_acl_rules',100000,67108864);
INSERT INTO auxiliary_usage VALUES('broker_acl_rules',0,0);
CREATE TRIGGER trg_aux_broker_acl_rules_admit BEFORE INSERT ON "broker_acl_rules" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_acl_rules'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."acl_id" AS BLOB)),0)+coalesce(length(CAST(NEW."action" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0)+coalesce(length(CAST(NEW."effect" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_acl_rules_insert AFTER INSERT ON "broker_acl_rules" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."acl_id" AS BLOB)),0)+coalesce(length(CAST(NEW."action" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0)+coalesce(length(CAST(NEW."effect" AS BLOB)),0)) WHERE domain='broker_acl_rules';
END;
CREATE TRIGGER trg_aux_broker_acl_rules_delete AFTER DELETE ON "broker_acl_rules" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."principal_id" AS BLOB)),0)+coalesce(length(CAST(OLD."acl_id" AS BLOB)),0)+coalesce(length(CAST(OLD."action" AS BLOB)),0)+coalesce(length(CAST(OLD."filter" AS BLOB)),0)+coalesce(length(CAST(OLD."effect" AS BLOB)),0)) WHERE domain='broker_acl_rules';
END;
CREATE TRIGGER trg_aux_broker_acl_rules_update BEFORE UPDATE ON "broker_acl_rules" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_acl_rules'
 AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."acl_id" AS BLOB)),0)+coalesce(length(CAST(NEW."action" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0)+coalesce(length(CAST(NEW."effect" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."principal_id" AS BLOB)),0)+coalesce(length(CAST(OLD."acl_id" AS BLOB)),0)+coalesce(length(CAST(OLD."action" AS BLOB)),0)+coalesce(length(CAST(OLD."filter" AS BLOB)),0)+coalesce(length(CAST(OLD."effect" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_acl_rules_updated AFTER UPDATE ON "broker_acl_rules" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."acl_id" AS BLOB)),0)+coalesce(length(CAST(NEW."action" AS BLOB)),0)+coalesce(length(CAST(NEW."filter" AS BLOB)),0)+coalesce(length(CAST(NEW."effect" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."principal_id" AS BLOB)),0)+coalesce(length(CAST(OLD."acl_id" AS BLOB)),0)+coalesce(length(CAST(OLD."action" AS BLOB)),0)+coalesce(length(CAST(OLD."filter" AS BLOB)),0)+coalesce(length(CAST(OLD."effect" AS BLOB)),0)) WHERE domain='broker_acl_rules';
END;

INSERT INTO auxiliary_budgets VALUES('broker_client_observations',100000,67108864);
INSERT INTO auxiliary_usage VALUES('broker_client_observations',0,0);
CREATE TRIGGER trg_aux_broker_client_observations_admit BEFORE INSERT ON "broker_client_observations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_client_observations'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_connection_id" AS BLOB)),0)+coalesce(length(CAST(NEW."listener_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_client_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_client_observations_insert AFTER INSERT ON "broker_client_observations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_connection_id" AS BLOB)),0)+coalesce(length(CAST(NEW."listener_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_client_id" AS BLOB)),0)) WHERE domain='broker_client_observations';
END;
CREATE TRIGGER trg_aux_broker_client_observations_delete AFTER DELETE ON "broker_client_observations" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_connection_id" AS BLOB)),0)+coalesce(length(CAST(OLD."listener_id" AS BLOB)),0)+coalesce(length(CAST(OLD."principal_id" AS BLOB)),0)+coalesce(length(CAST(OLD."mqtt_client_id" AS BLOB)),0)) WHERE domain='broker_client_observations';
END;
CREATE TRIGGER trg_aux_broker_client_observations_update BEFORE UPDATE ON "broker_client_observations" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='broker_client_observations'
 AND (128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_connection_id" AS BLOB)),0)+coalesce(length(CAST(NEW."listener_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_client_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_connection_id" AS BLOB)),0)+coalesce(length(CAST(OLD."listener_id" AS BLOB)),0)+coalesce(length(CAST(OLD."principal_id" AS BLOB)),0)+coalesce(length(CAST(OLD."mqtt_client_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_broker_client_observations_updated AFTER UPDATE ON "broker_client_observations" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."broker_id" AS BLOB)),0)+coalesce(length(CAST(NEW."client_connection_id" AS BLOB)),0)+coalesce(length(CAST(NEW."listener_id" AS BLOB)),0)+coalesce(length(CAST(NEW."principal_id" AS BLOB)),0)+coalesce(length(CAST(NEW."mqtt_client_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."broker_id" AS BLOB)),0)+coalesce(length(CAST(OLD."client_connection_id" AS BLOB)),0)+coalesce(length(CAST(OLD."listener_id" AS BLOB)),0)+coalesce(length(CAST(OLD."principal_id" AS BLOB)),0)+coalesce(length(CAST(OLD."mqtt_client_id" AS BLOB)),0)) WHERE domain='broker_client_observations';
END;

INSERT INTO auxiliary_budgets VALUES('message_queues',1000,8388608);
INSERT INTO auxiliary_usage VALUES('message_queues',0,0);
CREATE TRIGGER trg_aux_message_queues_admit BEFORE INSERT ON "message_queues" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='message_queues'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."queue_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_message_queues_insert AFTER INSERT ON "message_queues" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."queue_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='message_queues';
END;
CREATE TRIGGER trg_aux_message_queues_delete AFTER DELETE ON "message_queues" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."queue_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='message_queues';
END;
CREATE TRIGGER trg_aux_message_queues_update BEFORE UPDATE ON "message_queues" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='message_queues'
 AND (128+coalesce(length(CAST(NEW."queue_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."queue_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_message_queues_updated AFTER UPDATE ON "message_queues" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."queue_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."queue_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='message_queues';
END;

INSERT INTO auxiliary_budgets VALUES('routing_rules',10000,16777216);
INSERT INTO auxiliary_usage VALUES('routing_rules',0,0);
CREATE TRIGGER trg_aux_routing_rules_admit BEFORE INSERT ON "routing_rules" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='routing_rules'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_routing_rules_insert AFTER INSERT ON "routing_rules" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='routing_rules';
END;
CREATE TRIGGER trg_aux_routing_rules_delete AFTER DELETE ON "routing_rules" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."rule_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='routing_rules';
END;
CREATE TRIGGER trg_aux_routing_rules_update BEFORE UPDATE ON "routing_rules" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='routing_rules'
 AND (128+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."rule_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_routing_rules_updated AFTER UPDATE ON "routing_rules" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."name" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."rule_id" AS BLOB)),0)+coalesce(length(CAST(OLD."name" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='routing_rules';
END;

INSERT INTO auxiliary_budgets VALUES('routing_rule_revisions',100000,134217728);
INSERT INTO auxiliary_usage VALUES('routing_rule_revisions',0,0);
CREATE TRIGGER trg_aux_routing_rule_revisions_admit BEFORE INSERT ON "routing_rule_revisions" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='routing_rule_revisions'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_filter" AS BLOB)),0)+coalesce(length(CAST(NEW."predicate_json" AS BLOB)),0)+coalesce(length(CAST(NEW."target_queue_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_routing_rule_revisions_insert AFTER INSERT ON "routing_rule_revisions" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_filter" AS BLOB)),0)+coalesce(length(CAST(NEW."predicate_json" AS BLOB)),0)+coalesce(length(CAST(NEW."target_queue_id" AS BLOB)),0)) WHERE domain='routing_rule_revisions';
END;
CREATE TRIGGER trg_aux_routing_rule_revisions_delete AFTER DELETE ON "routing_rule_revisions" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."rule_id" AS BLOB)),0)+coalesce(length(CAST(OLD."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_filter" AS BLOB)),0)+coalesce(length(CAST(OLD."predicate_json" AS BLOB)),0)+coalesce(length(CAST(OLD."target_queue_id" AS BLOB)),0)) WHERE domain='routing_rule_revisions';
END;
CREATE TRIGGER trg_aux_routing_rule_revisions_update BEFORE UPDATE ON "routing_rule_revisions" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='routing_rule_revisions'
 AND (128+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_filter" AS BLOB)),0)+coalesce(length(CAST(NEW."predicate_json" AS BLOB)),0)+coalesce(length(CAST(NEW."target_queue_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."rule_id" AS BLOB)),0)+coalesce(length(CAST(OLD."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_filter" AS BLOB)),0)+coalesce(length(CAST(OLD."predicate_json" AS BLOB)),0)+coalesce(length(CAST(OLD."target_queue_id" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_routing_rule_revisions_updated AFTER UPDATE ON "routing_rule_revisions" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic_filter" AS BLOB)),0)+coalesce(length(CAST(NEW."predicate_json" AS BLOB)),0)+coalesce(length(CAST(NEW."target_queue_id" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."rule_id" AS BLOB)),0)+coalesce(length(CAST(OLD."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic_filter" AS BLOB)),0)+coalesce(length(CAST(OLD."predicate_json" AS BLOB)),0)+coalesce(length(CAST(OLD."target_queue_id" AS BLOB)),0)) WHERE domain='routing_rule_revisions';
END;

INSERT INTO auxiliary_budgets VALUES('route_attempts',200000,67108864);
INSERT INTO auxiliary_usage VALUES('route_attempts',0,0);
CREATE TRIGGER trg_aux_route_attempts_admit BEFORE INSERT ON "route_attempts" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='route_attempts'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."route_id" AS BLOB)),0)+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."queue_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_message_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_route_attempts_insert AFTER INSERT ON "route_attempts" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."route_id" AS BLOB)),0)+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."queue_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_message_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)) WHERE domain='route_attempts';
END;
CREATE TRIGGER trg_aux_route_attempts_delete AFTER DELETE ON "route_attempts" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."route_id" AS BLOB)),0)+coalesce(length(CAST(OLD."rule_id" AS BLOB)),0)+coalesce(length(CAST(OLD."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."queue_id" AS BLOB)),0)+coalesce(length(CAST(OLD."source_message_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='route_attempts';
END;
CREATE TRIGGER trg_aux_route_attempts_update BEFORE UPDATE ON "route_attempts" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='route_attempts'
 AND (128+coalesce(length(CAST(NEW."route_id" AS BLOB)),0)+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."queue_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_message_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."route_id" AS BLOB)),0)+coalesce(length(CAST(OLD."rule_id" AS BLOB)),0)+coalesce(length(CAST(OLD."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."queue_id" AS BLOB)),0)+coalesce(length(CAST(OLD."source_message_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_route_attempts_updated AFTER UPDATE ON "route_attempts" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."route_id" AS BLOB)),0)+coalesce(length(CAST(NEW."rule_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."queue_id" AS BLOB)),0)+coalesce(length(CAST(NEW."source_message_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."route_id" AS BLOB)),0)+coalesce(length(CAST(OLD."rule_id" AS BLOB)),0)+coalesce(length(CAST(OLD."source_profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."queue_id" AS BLOB)),0)+coalesce(length(CAST(OLD."source_message_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='route_attempts';
END;

INSERT INTO auxiliary_budgets VALUES('scheduled_jobs',10000,16777216);
INSERT INTO auxiliary_usage VALUES('scheduled_jobs',0,0);
CREATE TRIGGER trg_aux_scheduled_jobs_admit BEFORE INSERT ON "scheduled_jobs" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='scheduled_jobs'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_scheduled_jobs_insert AFTER INSERT ON "scheduled_jobs" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)) WHERE domain='scheduled_jobs';
END;
CREATE TRIGGER trg_aux_scheduled_jobs_delete AFTER DELETE ON "scheduled_jobs" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."job_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='scheduled_jobs';
END;
CREATE TRIGGER trg_aux_scheduled_jobs_update BEFORE UPDATE ON "scheduled_jobs" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='scheduled_jobs'
 AND (128+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."job_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_scheduled_jobs_updated AFTER UPDATE ON "scheduled_jobs" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."job_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)) WHERE domain='scheduled_jobs';
END;

INSERT INTO auxiliary_budgets VALUES('scheduled_job_revisions',100000,268435456);
INSERT INTO auxiliary_usage VALUES('scheduled_job_revisions',0,0);
CREATE TRIGGER trg_aux_scheduled_job_revisions_admit BEFORE INSERT ON "scheduled_job_revisions" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='scheduled_job_revisions'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)+coalesce(length(CAST(NEW."timezone_id" AS BLOB)),0)+coalesce(length(CAST(NEW."recurrence_spec" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_scheduled_job_revisions_insert AFTER INSERT ON "scheduled_job_revisions" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)+coalesce(length(CAST(NEW."timezone_id" AS BLOB)),0)+coalesce(length(CAST(NEW."recurrence_spec" AS BLOB)),0)) WHERE domain='scheduled_job_revisions';
END;
CREATE TRIGGER trg_aux_scheduled_job_revisions_delete AFTER DELETE ON "scheduled_job_revisions" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."job_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)+coalesce(length(CAST(OLD."timezone_id" AS BLOB)),0)+coalesce(length(CAST(OLD."recurrence_spec" AS BLOB)),0)) WHERE domain='scheduled_job_revisions';
END;
CREATE TRIGGER trg_aux_scheduled_job_revisions_update BEFORE UPDATE ON "scheduled_job_revisions" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='scheduled_job_revisions'
 AND (128+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)+coalesce(length(CAST(NEW."timezone_id" AS BLOB)),0)+coalesce(length(CAST(NEW."recurrence_spec" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."job_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)+coalesce(length(CAST(OLD."timezone_id" AS BLOB)),0)+coalesce(length(CAST(OLD."recurrence_spec" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_scheduled_job_revisions_updated AFTER UPDATE ON "scheduled_job_revisions" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."topic" AS BLOB)),0)+coalesce(length(CAST(NEW."payload" AS BLOB)),0)+coalesce(length(CAST(NEW."properties_json" AS BLOB)),0)+coalesce(length(CAST(NEW."timezone_id" AS BLOB)),0)+coalesce(length(CAST(NEW."recurrence_spec" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."job_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."topic" AS BLOB)),0)+coalesce(length(CAST(OLD."payload" AS BLOB)),0)+coalesce(length(CAST(OLD."properties_json" AS BLOB)),0)+coalesce(length(CAST(OLD."timezone_id" AS BLOB)),0)+coalesce(length(CAST(OLD."recurrence_spec" AS BLOB)),0)) WHERE domain='scheduled_job_revisions';
END;

INSERT INTO auxiliary_budgets VALUES('job_occurrences',100000,67108864);
INSERT INTO auxiliary_usage VALUES('job_occurrences',0,0);
CREATE TRIGGER trg_aux_job_occurrences_admit BEFORE INSERT ON "job_occurrences" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='job_occurrences'
 AND u.row_count<b.max_rows AND (128+coalesce(length(CAST(NEW."occurrence_id" AS BLOB)),0)+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."claim_token" AS BLOB)),0)+coalesce(length(CAST(NEW."publish_operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain budget exceeded'); END;
CREATE TRIGGER trg_aux_job_occurrences_insert AFTER INSERT ON "job_occurrences" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count+1,logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."occurrence_id" AS BLOB)),0)+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."claim_token" AS BLOB)),0)+coalesce(length(CAST(NEW."publish_operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0)) WHERE domain='job_occurrences';
END;
CREATE TRIGGER trg_aux_job_occurrences_delete AFTER DELETE ON "job_occurrences" BEGIN
 UPDATE auxiliary_usage SET row_count=row_count-1,logical_bytes=logical_bytes-(128+coalesce(length(CAST(OLD."occurrence_id" AS BLOB)),0)+coalesce(length(CAST(OLD."job_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."claim_token" AS BLOB)),0)+coalesce(length(CAST(OLD."publish_operation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='job_occurrences';
END;
CREATE TRIGGER trg_aux_job_occurrences_update BEFORE UPDATE ON "job_occurrences" WHEN NOT EXISTS(
 SELECT 1 FROM auxiliary_budgets b JOIN auxiliary_usage u USING(domain) WHERE b.domain='job_occurrences'
 AND (128+coalesce(length(CAST(NEW."occurrence_id" AS BLOB)),0)+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."claim_token" AS BLOB)),0)+coalesce(length(CAST(NEW."publish_operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."occurrence_id" AS BLOB)),0)+coalesce(length(CAST(OLD."job_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."claim_token" AS BLOB)),0)+coalesce(length(CAST(OLD."publish_operation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0))<=b.max_logical_bytes-u.logical_bytes)
BEGIN SELECT RAISE(ABORT,'auxiliary domain byte budget exceeded'); END;
CREATE TRIGGER trg_aux_job_occurrences_updated AFTER UPDATE ON "job_occurrences" BEGIN
 UPDATE auxiliary_usage SET logical_bytes=logical_bytes+(128+coalesce(length(CAST(NEW."occurrence_id" AS BLOB)),0)+coalesce(length(CAST(NEW."job_id" AS BLOB)),0)+coalesce(length(CAST(NEW."profile_id" AS BLOB)),0)+coalesce(length(CAST(NEW."state" AS BLOB)),0)+coalesce(length(CAST(NEW."claim_token" AS BLOB)),0)+coalesce(length(CAST(NEW."publish_operation_id" AS BLOB)),0)+coalesce(length(CAST(NEW."reason_code" AS BLOB)),0))-(128+coalesce(length(CAST(OLD."occurrence_id" AS BLOB)),0)+coalesce(length(CAST(OLD."job_id" AS BLOB)),0)+coalesce(length(CAST(OLD."profile_id" AS BLOB)),0)+coalesce(length(CAST(OLD."state" AS BLOB)),0)+coalesce(length(CAST(OLD."claim_token" AS BLOB)),0)+coalesce(length(CAST(OLD."publish_operation_id" AS BLOB)),0)+coalesce(length(CAST(OLD."reason_code" AS BLOB)),0)) WHERE domain='job_occurrences';
END;

INSERT INTO schema_migrations(version,name,applied_at_ms) VALUES(1,'initial_schema',CAST(unixepoch()*1000 AS INTEGER));
PRAGMA user_version=1;
COMMIT;
-- Verify PRAGMA foreign_key_check; PRAGMA integrity_check; in migration runner.
