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
CREATE TABLE "employees" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "full_name" varchar NOT NULL, "email" varchar NOT NULL, "employment_type" varchar NOT NULL, "joined_on" date NOT NULL, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL, "country_id" integer NOT NULL, "last_working_day" date /*application='Backend'*/, CONSTRAINT "fk_rails_eb26439f43"
FOREIGN KEY ("country_id")
  REFERENCES "countries" ("id")
);
CREATE UNIQUE INDEX "index_employees_on_email" ON "employees" ("email") /*application='Backend'*/;
CREATE INDEX "index_employees_on_country_id" ON "employees" ("country_id") /*application='Backend'*/;
CREATE TABLE "salary_histories" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "employee_id" integer NOT NULL, "country_id" integer NOT NULL, "job_title_id" integer NOT NULL, "annual_salary" integer NOT NULL, "currency" varchar(3) NOT NULL, "added_on" date NOT NULL, "reason" varchar NOT NULL, "note" text, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL, "recorded_by_id" integer NOT NULL, CONSTRAINT "fk_rails_47d0b03983"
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
, CONSTRAINT annual_salary_positive CHECK (annual_salary > 0), CONSTRAINT reason_allowed CHECK (reason IN ('joining', 'annual_raise', 'promotion', 'adjustment', 'correction')));
CREATE INDEX "index_salary_histories_on_country_id" ON "salary_histories" ("country_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_job_title_id" ON "salary_histories" ("job_title_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_employee_id_and_added_on" ON "salary_histories" ("employee_id", "added_on") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_reason_and_added_on" ON "salary_histories" ("reason", "added_on") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_recorded_by_id" ON "salary_histories" ("recorded_by_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_latest_line" ON "salary_histories" ("employee_id") /*application='Backend'*/;
CREATE TRIGGER salary_histories_no_back_dating BEFORE INSERT ON salary_histories WHEN EXISTS (SELECT 1 FROM salary_histories s WHERE s.employee_id = NEW.employee_id AND s.added_on > NEW.added_on) BEGIN SELECT RAISE(ABORT, 'a salary line can''t be dated before the person''s latest line'); END;
CREATE TRIGGER salary_histories_never_updated BEFORE UPDATE ON salary_histories BEGIN SELECT RAISE(ABORT, 'salary histories are only ever added: they cannot be changed'); END;
CREATE TRIGGER salary_histories_never_deleted BEFORE DELETE ON salary_histories BEGIN SELECT RAISE(ABORT, 'salary histories are only ever added: they cannot be deleted'); END;
CREATE VIEW current_salaries AS
SELECT s.* FROM salary_histories s
WHERE s.added_on <= date('now')
  AND NOT EXISTS (
    SELECT 1 FROM salary_histories later
    WHERE later.employee_id = s.employee_id AND later.added_on <= date('now') AND later.id > s.id
  )
 /*application='Backend'*/
/* current_salaries(id,employee_id,country_id,job_title_id,annual_salary,currency,added_on,reason,note,created_at,updated_at,recorded_by_id) */;
CREATE INDEX "index_employees_on_last_working_day" ON "employees" ("last_working_day") /*application='Backend'*/;
INSERT INTO "schema_migrations" (version) VALUES
('20261223090000'),
('20261218150000'),
('20261218140000'),
('20261218131000'),
('20261218130000'),
('20261218120000'),
('20261218111000'),
('20261218110000'),
('20261218090241'),
('20261218090113'),
('20261218084217'),
('20261218084140'),
('20261218075730');

