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

ActiveRecord::Schema[8.1].define(version: 2026_12_18_084217) do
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
    t.string "department", null: false
    t.string "job_title", null: false
    t.string "employment_type", null: false
    t.date "joined_on", null: false
    t.date "exited_on"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "country_id", null: false
    t.index ["country_id", "job_title"], name: "index_employees_on_country_id_and_job_title"
    t.index ["country_id"], name: "index_employees_on_country_id"
    t.index ["department"], name: "index_employees_on_department"
    t.index ["email"], name: "index_employees_on_email", unique: true
    t.index ["exited_on"], name: "index_employees_on_exited_on"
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

  add_foreign_key "employees", "countries"
  add_foreign_key "job_titles", "departments"
end
