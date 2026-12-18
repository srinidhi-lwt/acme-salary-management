# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_18_120000) do
  create_table "countries", force: :cascade do |t|
    t.string "code", limit: 2, null: false
    t.string "name", null: false
    t.string "currency", limit: 3, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["code"], name: "index_countries_on_code", unique: true
    t.index ["name"], name: "index_countries_on_name", unique: true
  end

  create_table "departments", force: :cascade do |t|
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["name"], name: "index_departments_on_name", unique: true
  end

  create_table "employees", force: :cascade do |t|
    t.string "full_name", null: false
    t.string "email", null: false
    t.string "employment_type", null: false
    t.date "joined_on", null: false
    t.date "exited_on"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "country_id", null: false
    t.integer "exit_recorded_by_id"
    t.date "exit_recorded_on"
    t.text "exit_note"
    t.index ["country_id"], name: "index_employees_on_country_id"
    t.index ["email"], name: "index_employees_on_email", unique: true
    t.index ["exit_recorded_by_id"], name: "index_employees_on_exit_recorded_by_id"
    t.index ["exited_on"], name: "index_employees_on_exited_on"
    t.check_constraint "(exited_on IS NULL) = (exit_recorded_by_id IS NULL) AND (exited_on IS NULL) = (exit_recorded_on IS NULL)", name: "exit_recorded_with_exit_date"
  end

  create_table "job_titles", force: :cascade do |t|
    t.integer "department_id", null: false
    t.string "title", null: false
    t.integer "level", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["department_id", "level"], name: "index_job_titles_on_department_id_and_level", unique: true
    t.index ["department_id"], name: "index_job_titles_on_department_id"
    t.index ["title"], name: "index_job_titles_on_title", unique: true
  end

  create_table "salary_histories", force: :cascade do |t|
    t.integer "employee_id", null: false
    t.integer "country_id", null: false
    t.integer "job_title_id", null: false
    t.integer "annual_salary", null: false
    t.string "currency", limit: 3, null: false
    t.date "added_on", null: false
    t.date "edited_on"
    t.boolean "is_current", default: false, null: false
    t.string "reason", null: false
    t.text "note"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "recorded_by_id", null: false
    t.integer "edited_by_id"
    t.index ["country_id", "job_title_id", "annual_salary"], name: "index_salary_histories_current_for_insights", where: "is_current"
    t.index ["country_id"], name: "index_salary_histories_on_country_id"
    t.index ["edited_by_id"], name: "index_salary_histories_on_edited_by_id"
    t.index ["employee_id", "added_on"], name: "index_salary_histories_on_employee_id_and_added_on"
    t.index ["employee_id"], name: "index_salary_histories_one_current_per_employee", unique: true, where: "is_current"
    t.index ["job_title_id"], name: "index_salary_histories_on_job_title_id"
    t.index ["reason", "added_on"], name: "index_salary_histories_on_reason_and_added_on"
    t.index ["recorded_by_id"], name: "index_salary_histories_on_recorded_by_id"
    t.check_constraint "(edited_on IS NULL) = (edited_by_id IS NULL)", name: "edited_by_matches_edited_on"
    t.check_constraint "(is_current AND edited_on IS NULL) OR (NOT is_current AND edited_on IS NOT NULL)", name: "edited_on_matches_is_current"
    t.check_constraint "annual_salary > 0", name: "annual_salary_positive"
    t.check_constraint "reason IN ('joining', 'annual_raise', 'promotion', 'adjustment', 'correction')", name: "reason_allowed"
  end

  create_table "users", force: :cascade do |t|
    t.string "name", null: false
    t.string "email", null: false
    t.string "role", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["email"], name: "index_users_on_email", unique: true
  end

  add_foreign_key "employees", "countries"
  add_foreign_key "employees", "users", column: "exit_recorded_by_id"
  add_foreign_key "job_titles", "departments"
  add_foreign_key "salary_histories", "countries"
  add_foreign_key "salary_histories", "employees"
  add_foreign_key "salary_histories", "job_titles"
  add_foreign_key "salary_histories", "users", column: "edited_by_id"
  add_foreign_key "salary_histories", "users", column: "recorded_by_id"
end
