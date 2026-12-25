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
CREATE INDEX "index_employees_on_last_working_day" ON "employees" ("last_working_day") /*application='Backend'*/;
CREATE TABLE "rating_levels" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "score" integer NOT NULL, "out_of" integer DEFAULT 10 NOT NULL, "label" varchar NOT NULL, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL, CONSTRAINT rating_score_within_scale CHECK (score BETWEEN 1 AND out_of));
CREATE UNIQUE INDEX "index_rating_levels_on_score" ON "rating_levels" ("score") /*application='Backend'*/;
CREATE TABLE "review_cycles" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "name" varchar NOT NULL, "starts_on" date NOT NULL, "ends_on" date NOT NULL, "raise_effective_on" date NOT NULL, "status" varchar DEFAULT 'draft' NOT NULL, "created_by_id" integer NOT NULL, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL, CONSTRAINT "fk_rails_3456e541e1"
FOREIGN KEY ("created_by_id")
  REFERENCES "users" ("id")
, CONSTRAINT review_cycle_status_allowed CHECK (status IN ('draft', 'raised')), CONSTRAINT review_cycle_dates_in_order CHECK (starts_on < ends_on AND ends_on < raise_effective_on));
CREATE UNIQUE INDEX "index_review_cycles_on_name" ON "review_cycles" ("name") /*application='Backend'*/;
CREATE INDEX "index_review_cycles_on_created_by_id" ON "review_cycles" ("created_by_id") /*application='Backend'*/;
CREATE TABLE "performance_reviews" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "review_cycle_id" integer NOT NULL, "employee_id" integer NOT NULL, "rating_level_id" integer NOT NULL, "promoted" boolean DEFAULT FALSE NOT NULL, "rated_on" date NOT NULL, "created_at" datetime(6) NOT NULL, CONSTRAINT "fk_rails_1508abd8e5"
FOREIGN KEY ("review_cycle_id")
  REFERENCES "review_cycles" ("id")
, CONSTRAINT "fk_rails_5a077795a8"
FOREIGN KEY ("employee_id")
  REFERENCES "employees" ("id")
, CONSTRAINT "fk_rails_99e775a037"
FOREIGN KEY ("rating_level_id")
  REFERENCES "rating_levels" ("id")
);
CREATE INDEX "index_performance_reviews_on_review_cycle_id" ON "performance_reviews" ("review_cycle_id") /*application='Backend'*/;
CREATE INDEX "index_performance_reviews_on_employee_id" ON "performance_reviews" ("employee_id") /*application='Backend'*/;
CREATE INDEX "index_performance_reviews_on_rating_level_id" ON "performance_reviews" ("rating_level_id") /*application='Backend'*/;
CREATE UNIQUE INDEX "index_performance_reviews_one_per_cycle" ON "performance_reviews" ("review_cycle_id", "employee_id") /*application='Backend'*/;
CREATE TABLE "raise_rule_batches" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "review_cycle_id" integer NOT NULL, "created_by_id" integer NOT NULL, "created_at" datetime(6) NOT NULL, CONSTRAINT "fk_rails_7cf696c06c"
FOREIGN KEY ("review_cycle_id")
  REFERENCES "review_cycles" ("id")
, CONSTRAINT "fk_rails_cc1e1be6a2"
FOREIGN KEY ("created_by_id")
  REFERENCES "users" ("id")
);
CREATE INDEX "index_raise_rule_batches_on_review_cycle_id" ON "raise_rule_batches" ("review_cycle_id") /*application='Backend'*/;
CREATE INDEX "index_raise_rule_batches_on_created_by_id" ON "raise_rule_batches" ("created_by_id") /*application='Backend'*/;
CREATE TABLE "raise_rules" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "review_cycle_id" integer NOT NULL, "country_id" integer NOT NULL, "department_id" integer NOT NULL, "rating_level_id" integer NOT NULL, "raise_percent" decimal(5,2) NOT NULL, "promotion_extra_percent" decimal(5,2), "raise_rule_batch_id" integer NOT NULL, "raise_rule_line_id" integer NOT NULL, "created_at" datetime(6) NOT NULL, rsu_percent decimal(5,2) DEFAULT 0 NOT NULL CONSTRAINT raise_rule_rsu_in_range CHECK (rsu_percent BETWEEN 0 AND 100) /*application='Backend'*/, variable_pay_amount decimal(14,2) DEFAULT 0 NOT NULL CONSTRAINT raise_rule_variable_pay_not_negative CHECK (variable_pay_amount >= 0) /*application='Backend'*/, CONSTRAINT "fk_rails_81e259d39a"
FOREIGN KEY ("review_cycle_id")
  REFERENCES "review_cycles" ("id")
, CONSTRAINT "fk_rails_c7612dd093"
FOREIGN KEY ("country_id")
  REFERENCES "countries" ("id")
, CONSTRAINT "fk_rails_424ef3e7bf"
FOREIGN KEY ("department_id")
  REFERENCES "departments" ("id")
, CONSTRAINT "fk_rails_76b9ddc7b3"
FOREIGN KEY ("rating_level_id")
  REFERENCES "rating_levels" ("id")
, CONSTRAINT "fk_rails_e317b592c4"
FOREIGN KEY ("raise_rule_batch_id")
  REFERENCES "raise_rule_batches" ("id")
, CONSTRAINT "fk_rails_11d831471c"
FOREIGN KEY ("raise_rule_line_id")
  REFERENCES "raise_rule_lines" ("id")
, CONSTRAINT raise_percent_in_range CHECK (raise_percent BETWEEN 0 AND 100), CONSTRAINT promotion_extra_percent_in_range CHECK (promotion_extra_percent IS NULL OR promotion_extra_percent BETWEEN 0 AND 100));
CREATE INDEX "index_raise_rules_on_country_id" ON "raise_rules" ("country_id") /*application='Backend'*/;
CREATE INDEX "index_raise_rules_on_department_id" ON "raise_rules" ("department_id") /*application='Backend'*/;
CREATE INDEX "index_raise_rules_on_rating_level_id" ON "raise_rules" ("rating_level_id") /*application='Backend'*/;
CREATE INDEX "index_raise_rules_on_raise_rule_batch_id" ON "raise_rules" ("raise_rule_batch_id") /*application='Backend'*/;
CREATE INDEX "index_raise_rules_on_raise_rule_line_id" ON "raise_rules" ("raise_rule_line_id") /*application='Backend'*/;
CREATE INDEX "index_raise_rules_on_combination" ON "raise_rules" ("review_cycle_id", "country_id", "department_id", "rating_level_id") /*application='Backend'*/;
CREATE TABLE "raise_rule_lines" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "raise_rule_batch_id" integer NOT NULL, "position" integer NOT NULL, "kind" varchar NOT NULL, "rating_level_ids" text NOT NULL, "country_ids" text NOT NULL, "department_ids" text NOT NULL, "raise_percent" decimal(5,2), "promotion_extra_percent" decimal(5,2), "created_at" datetime(6) NOT NULL, rsu_percent decimal(5,2) CONSTRAINT raise_rule_line_rsu_in_range CHECK (rsu_percent BETWEEN 0 AND 100) /*application='Backend'*/, variable_pay_amount decimal(14,2) CONSTRAINT raise_rule_line_variable_pay_not_negative CHECK (variable_pay_amount >= 0) /*application='Backend'*/, CONSTRAINT "fk_rails_05c1f6c375"
FOREIGN KEY ("raise_rule_batch_id")
  REFERENCES "raise_rule_batches" ("id")
, CONSTRAINT raise_rule_line_kind_allowed CHECK (kind IN ('default', 'exception')), CONSTRAINT raise_rule_line_lists_are_json CHECK (json_valid(rating_level_ids) AND json_valid(country_ids) AND json_valid(department_ids)), CONSTRAINT raise_rule_line_raise_in_range CHECK (raise_percent BETWEEN 0 AND 100), CONSTRAINT raise_rule_line_promotion_in_range CHECK (promotion_extra_percent IS NULL OR promotion_extra_percent BETWEEN 0 AND 100));
CREATE UNIQUE INDEX "index_raise_rule_lines_on_raise_rule_batch_id_and_position" ON "raise_rule_lines" ("raise_rule_batch_id", "position") /*application='Backend'*/;
CREATE TABLE "salary_histories" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "employee_id" integer NOT NULL, "country_id" integer NOT NULL, "job_title_id" integer NOT NULL, "annual_salary" decimal(14,2) NOT NULL, "currency" varchar(3) NOT NULL, "added_on" date NOT NULL, "reason" varchar NOT NULL, "note" text, "created_at" datetime(6) NOT NULL, "updated_at" datetime(6) NOT NULL, "recorded_by_id" integer NOT NULL, "review_cycle_id" integer, "variable_pay_amount" decimal(14,2), "rsu_amount" decimal(14,2), CONSTRAINT "fk_rails_a5642d546c"
FOREIGN KEY ("review_cycle_id")
  REFERENCES "review_cycles" ("id")
, CONSTRAINT "fk_rails_47d0b03983"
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
, CONSTRAINT annual_salary_positive CHECK (annual_salary > 0), CONSTRAINT reason_allowed CHECK (reason IN ('joining', 'annual_raise', 'promotion', 'adjustment', 'correction')), CONSTRAINT variable_pay_on_joining_or_year_end CHECK (variable_pay_amount IS NULL OR (variable_pay_amount > 0 AND (reason = 'joining' OR review_cycle_id IS NOT NULL))), CONSTRAINT rsu_on_year_end CHECK (rsu_amount IS NULL OR (rsu_amount > 0 AND review_cycle_id IS NOT NULL)));
CREATE INDEX "index_salary_histories_on_country_id" ON "salary_histories" ("country_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_job_title_id" ON "salary_histories" ("job_title_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_employee_id_and_added_on" ON "salary_histories" ("employee_id", "added_on") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_reason_and_added_on" ON "salary_histories" ("reason", "added_on") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_recorded_by_id" ON "salary_histories" ("recorded_by_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_latest_line" ON "salary_histories" ("employee_id") /*application='Backend'*/;
CREATE INDEX "index_salary_histories_on_review_cycle_id" ON "salary_histories" ("review_cycle_id") /*application='Backend'*/;
CREATE TRIGGER salary_histories_no_back_dating BEFORE INSERT ON salary_histories WHEN EXISTS (SELECT 1 FROM salary_histories s WHERE s.employee_id = NEW.employee_id AND s.added_on > NEW.added_on) BEGIN SELECT RAISE(ABORT, 'a salary line can''t be dated before the person''s latest line'); END;
CREATE VIEW current_salaries AS
SELECT s.* FROM salary_histories s
WHERE s.added_on <= date('now')
  AND NOT EXISTS (
    SELECT 1 FROM salary_histories later
    WHERE later.employee_id = s.employee_id AND later.added_on <= date('now') AND later.id > s.id
  )
 /*application='Backend'*/ /*application='Backend'*/ /*application='Backend'*/ /*application='Backend'*/
/* current_salaries(id,employee_id,country_id,job_title_id,annual_salary,currency,added_on,reason,note,created_at,updated_at,recorded_by_id,review_cycle_id,variable_pay_amount,rsu_amount) */
/* current_salaries(id,employee_id,country_id,job_title_id,annual_salary,currency,added_on,reason,note,created_at,updated_at,recorded_by_id,review_cycle_id,variable_pay_amount,rsu_amount) */;
CREATE TRIGGER raise_rules_never_updated BEFORE UPDATE ON raise_rules BEGIN SELECT RAISE(ABORT, 'raise rules are only ever added: they cannot be changed'); END;
CREATE TRIGGER raise_rules_never_deleted BEFORE DELETE ON raise_rules BEGIN SELECT RAISE(ABORT, 'raise rules are only ever added: they cannot be deleted'); END;
CREATE TRIGGER raise_rule_lines_never_updated BEFORE UPDATE ON raise_rule_lines BEGIN SELECT RAISE(ABORT, 'raise rule lines are only ever added: they cannot be changed'); END;
CREATE TRIGGER raise_rule_lines_never_deleted BEFORE DELETE ON raise_rule_lines BEGIN SELECT RAISE(ABORT, 'raise rule lines are only ever added: they cannot be deleted'); END;
CREATE TRIGGER raise_rule_batches_never_updated BEFORE UPDATE ON raise_rule_batches BEGIN SELECT RAISE(ABORT, 'raise rule batches are only ever added: they cannot be changed'); END;
CREATE TRIGGER raise_rule_batches_never_deleted BEFORE DELETE ON raise_rule_batches BEGIN SELECT RAISE(ABORT, 'raise rule batches are only ever added: they cannot be deleted'); END;
CREATE TRIGGER performance_reviews_never_updated BEFORE UPDATE ON performance_reviews BEGIN SELECT RAISE(ABORT, 'performance reviews are only ever added: they cannot be changed'); END;
CREATE TRIGGER performance_reviews_never_deleted BEFORE DELETE ON performance_reviews BEGIN SELECT RAISE(ABORT, 'performance reviews are only ever added: they cannot be deleted'); END;
CREATE TRIGGER salary_histories_never_updated BEFORE UPDATE ON salary_histories BEGIN SELECT RAISE(ABORT, 'salary histories are only ever added: they cannot be changed'); END;
CREATE TRIGGER salary_histories_never_deleted BEFORE DELETE ON salary_histories BEGIN SELECT RAISE(ABORT, 'salary histories are only ever added: they cannot be deleted'); END;
CREATE UNIQUE INDEX "index_salary_histories_one_per_cycle" ON "salary_histories" ("employee_id", "review_cycle_id") WHERE review_cycle_id IS NOT NULL /*application='Backend'*/;
INSERT INTO "schema_migrations" (version) VALUES
('20261225110000'),
('20261224100000'),
('20261223160000'),
('20261223150000'),
('20261223140000'),
('20261223131000'),
('20261223130000'),
('20261223120000'),
('20261223101000'),
('20261223100000'),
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

