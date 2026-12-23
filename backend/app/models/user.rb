# Someone who uses the app: today, a member of the HR team who records
# pay changes (role says which). Kept even after they leave, so the
# audit trail always names a real person.
class User < ApplicationRecord
  has_many :recorded_salary_lines, class_name: "SalaryHistory", foreign_key: :recorded_by_id,
                                   dependent: :restrict_with_error, inverse_of: :recorded_by
  has_many :created_raise_rule_batches, class_name: "RaiseRuleBatch", foreign_key: :created_by_id,
                                       dependent: :restrict_with_error, inverse_of: :created_by
  has_many :created_review_cycles, class_name: "ReviewCycle", foreign_key: :created_by_id,
                                   dependent: :restrict_with_error, inverse_of: :created_by
  normalizes :email, with: ->(value) { value.strip.downcase }
  normalizes :name, :role, with: ->(value) { value.squish }

  validates :name, :role, presence: true
  validates :email, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
end
