class ReviewCycleSerializer
  def initialize(cycle)
    @cycle = cycle
  end

  def as_json(*)
    {
      id: @cycle.id,
      name: @cycle.name,
      starts_on: @cycle.starts_on,
      ends_on: @cycle.ends_on,
      raise_effective_on: @cycle.raise_effective_on,
      status: @cycle.status
    }
  end
end
