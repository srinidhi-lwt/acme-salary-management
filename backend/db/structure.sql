CREATE TABLE "schema_migrations" ("version" varchar NOT NULL PRIMARY KEY);
CREATE TABLE "ar_internal_metadata" ("key" varchar NOT NULL PRIMARY KEY, "value" varchar, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL);
CREATE TABLE "countries" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "code" varchar(2) NOT NULL, "name" varchar NOT NULL, "currency" varchar(3) NOT NULL, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL);
CREATE UNIQUE INDEX "index_countries_on_code" ON "countries" ("code") /*application='Backend'*/;
CREATE UNIQUE INDEX "index_countries_on_name" ON "countries" ("name") /*application='Backend'*/;
CREATE TABLE "departments" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "name" varchar NOT NULL, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL);
CREATE UNIQUE INDEX "index_departments_on_name" ON "departments" ("name") /*application='Backend'*/;
CREATE TABLE "job_titles" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "department_id" integer NOT NULL, "title" varchar NOT NULL, "level" integer NOT NULL, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL, CONSTRAINT "fk_rails_a89cac1a3a"
FOREIGN KEY ("department_id")
  REFERENCES "departments" ("id")
);
CREATE INDEX "index_job_titles_on_department_id" ON "job_titles" ("department_id") /*application='Backend'*/;
CREATE UNIQUE INDEX "index_job_titles_on_title" ON "job_titles" ("title") /*application='Backend'*/;
CREATE UNIQUE INDEX "index_job_titles_on_department_id_and_level" ON "job_titles" ("department_id", "level") /*application='Backend'*/;
CREATE TABLE "users" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "name" varchar NOT NULL, "email" varchar NOT NULL, "role" varchar NOT NULL, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL);
CREATE UNIQUE INDEX "index_users_on_email" ON "users" ("email") /*application='Backend'*/;
CREATE TABLE "salary_histories" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "employee_id" integer NOT NULL, "country_id" integer NOT NULL, "job_title_id" integer NOT NULL, "annual_salary" integer NOT NULL, "currency" varchar(3) NOT NULL, "added_on" date NOT NULL, "edited_on" date, "is_current" boolean DEFAULT FALSE NOT NULL, "reason" varchar NOT NULL, "note" text, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL, "recorded_by_id" integer NOT NULL, "edited_by_id" integer, CONSTRAINT "fk_rails_47d0b03983"
FOREIGN KEY ("recorded_by_id")
  REFERENCES "users" ("id")
, CONSTRAINT "fk_rails_a3b36de813"
FOREIGN KEY ("employee_id")
  REFERENCES "employees" ("id")
, CONSTRAINT "fk_rails_40f071312f"
FOREIGN KEY ("country_id")
  REFERENCES "countries" ("id")
, CONSTRAINT "fk_rails_898a7f469a"
FOREIGN KEY ("job_title_id")
  REFERENCES "job_titles" ("id")
, CONSTRAINT "fk_rails_e38b688f01"
FOREIGN KEY ("edited_by_id")
  REFERENCES "users" ("id")
, CONSTRAINT annual_salary_positive CHECK (annual_salary > 0), CONSTRAINT reason_allowed CHECK (reason IN ('joining', 'annual_raise', 'promotion', 'adjustment', 'correction')), CONSTRAINT edited_on_matches_is_current CHECK ((is_current AND edited_on IS NULL) OR (NOT is_current AND edited_on IS NOT NULL)), CONSTRAINT edited_by_matches_edited_on CHECK ((edited_on IS NULL) = (edited_by_id IS NULL)));
CREATE INDEX "index_salary_histories_on_country_id" ON "salary_histories" ("country_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_job_title_id" ON "salary_histories" ("job_title_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_employee_id_and_added_on" ON "salary_histories" ("employee_id", "added_on") /*application='Backend'*/;
CREATE UNIQUE INDEX "index_salary_histories_one_current_per_employee" ON "salary_histories" ("employee_id") WHERE is_current /*application='Backend'*/;
CREATE INDEX "index_salary_histories_current_for_insights" ON "salary_histories" ("country_id", "job_title_id", "annual_salary") WHERE is_current /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_reason_and_added_on" ON "salary_histories" ("reason", "added_on") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_recorded_by_id" ON "salary_histories" ("recorded_by_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_edited_by_id" ON "salary_histories" ("edited_by_id") /*application='Backend'*/;
CREATE TABLE "employees" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "full_name" varchar NOT NULL, "email" varchar NOT NULL, "employment_type" varchar NOT NULL, "joined_on" date NOT NULL, "exited_on" date, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL, "country_id" integer NOT NULL, "exit_recorded_by_id" integer, "exit_recorded_on" date, "exit_note" text, CONSTRAINT "fk_rails_f0ee9919fb"
FOREIGN KEY ("exit_recorded_by_id")
  REFERENCES "users" ("id")
, CONSTRAINT "fk_rails_eb26439f43"
FOREIGN KEY ("country_id")
  REFERENCES "countries" ("id")
, CONSTRAINT exit_recorded_with_exit_date CHECK ((exited_on IS NULL) = (exit_recorded_by_id IS NULL) AND (exited_on IS NULL) = (exit_recorded_on IS NULL)));
CREATE UNIQUE INDEX "index_employees_on_email" ON "employees" ("email") /*application='Backend'*/;
CREATE INDEX "index_employees_on_exited_on" ON "employees" ("exited_on") /*application='Backend'*/;
CREATE INDEX "index_employees_on_country_id" ON "employees" ("country_id") /*application='Backend'*/;
CREATE INDEX "index_employees_on_exit_recorded_by_id" ON "employees" ("exit_recorded_by_id") /*application='Backend'*/;
CREATE TABLE "exit_events" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "employee_id" integer NOT NULL, "kind" varchar NOT NULL, "last_working_day" date, "let_go" boolean DEFAULT FALSE NOT NULL, "note" text, "cancels_id" integer, "recorded_by_id" integer NOT NULL, "recorded_on" date NOT NULL, "created_at" datetime(6) NOT NULL, CONSTRAINT "fk_rails_da091f20a8"
FOREIGN KEY ("employee_id")
  REFERENCES "employees" ("id")
, CONSTRAINT "fk_rails_119d4368ac"
FOREIGN KEY ("cancels_id")
  REFERENCES "exit_events" ("id")
, CONSTRAINT "fk_rails_65219b59b8"
FOREIGN KEY ("recorded_by_id")
  REFERENCES "users" ("id")
, CONSTRAINT exit_event_kind_allowed CHECK (kind IN ('recorded', 'cancelled')), CONSTRAINT exit_event_fields_match_kind CHECK ((kind = 'recorded' AND last_working_day IS NOT NULL AND cancels_id IS NULL) OR (kind = 'cancelled' AND last_working_day IS NULL AND cancels_id IS NOT NULL)));
CREATE INDEX "index_exit_events_on_employee_id" ON "exit_events" ("employee_id") /*application='Backend'*/;
CREATE UNIQUE INDEX "index_exit_events_on_cancels_id" ON "exit_events" ("cancels_id") /*application='Backend'*/;
CREATE INDEX "index_exit_events_on_recorded_by_id" ON "exit_events" ("recorded_by_id") /*application='Backend'*/;
CREATE TRIGGER exit_events_never_updated BEFORE UPDATE ON exit_events
BEGIN SELECT RAISE(ABORT, 'exit events are only ever added: they cannot be changed'); END;
CREATE TRIGGER exit_events_never_deleted BEFORE DELETE ON exit_events
BEGIN SELECT RAISE(ABORT, 'exit events are only ever added: they cannot be deleted'); END;
CREATE TRIGGER exit_events_cancel_a_recorded_exit BEFORE INSERT ON exit_events
WHEN NEW.kind = 'cancelled' AND NOT EXISTS (
  SELECT 1 FROM exit_events r
  WHERE r.id = NEW.cancels_id AND r.kind = 'recorded' AND r.employee_id = NEW.employee_id
)
BEGIN SELECT RAISE(ABORT, 'a cancellation must point to a recorded exit of the same person'); END;
CREATE VIEW current_exits AS
SELECT e.id AS exit_event_id, e.employee_id, e.last_working_day, e.let_go, e.note,
       e.recorded_by_id, e.recorded_on
FROM exit_events e
WHERE e.kind = 'recorded'
  AND NOT EXISTS (SELECT 1 FROM exit_events c WHERE c.cancels_id = e.id)
 /*application='Backend'*/
/* current_exits(exit_event_id,employee_id,last_working_day,let_go,note,recorded_by_id,recorded_on) */;
INSERT INTO "schema_migrations" (version) VALUES
('20261218130000'),
('20261218120000'),
('20261218111000'),
('20261218110000'),
('20261218090241'),
('20261218090113'),
('20261218084217'),
('20261218084140'),
('20261218075730');

