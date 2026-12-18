# Changes a person's full name and email: the only details HR edits
# directly. The employee row is updated in place (salary history and exit
# events stay only ever added to). Country never changes; job title, pay
# and employment type go through a pay change; code and joining date are
# fixed. Someone who has left can't be edited: their record is final.
class EmployeeDetailsEdit
  include ActiveModel::Model

  attr_accessor :employee, :full_name, :email
  attr_writer :today

  def today = @today || Date.current

  def save
    if employee.exited?(today)
      errors.add(:base, "#{employee.full_name} has left, so their details can't be changed")
      return false
    end

    employee.assign_attributes(full_name: full_name.to_s, email: email.to_s)
    return true if employee.save

    employee.errors.each { |error| errors.add(error.attribute, error.message) }
    false
  rescue ActiveRecord::RecordNotUnique
    # Someone else took the email between the check and the save.
    errors.add(:email, Employee::EMAIL_TAKEN)
    false
  end
end
