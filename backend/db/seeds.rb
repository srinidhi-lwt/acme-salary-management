# Fills the database with the lists HR picks from and 10,000 sample
# employees with full salary histories, and review cycles and ratings from
# FY 2021–22 on (SampleData::ROUNDS_FROM).
# Safe to run again: it replaces
# all employees and salary history.
#
#   bin/rails db:seed                        # 10,000 employees
#   SEED_EMPLOYEES=500 bin/rails db:seed     # a smaller set
#   SEED_SET=play bin/rails db:seed          # 20 hand-picked people in India and the US,
#                                            # 4 departments, 2 rounds (PlayPeople)
#   SEED_SET=play SEED_CYCLES=none bin/rails db:seed
#                                            # the same 20 and their pay, no cycles,
#                                            # ratings or rules: start from scratch
count = Integer(ENV.fetch("SEED_EMPLOYEES", 10_000))
play = ENV["SEED_SET"] == "play"
people = PlayPeople::LIST if play
rounds_from = play ? PlayPeople::ROUNDS_FROM : SampleData::ROUNDS_FROM
cycles = ENV["SEED_CYCLES"] != "none"
started = Process.clock_gettime(Process::CLOCK_MONOTONIC)

ReferenceData.load!(**(play ? { countries: PlayPeople::COUNTRIES, departments: PlayPeople::DEPARTMENTS } : {}))
result = SampleData.generate!(count:, people:, rounds_from:, cycles:)

seconds = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started

puts format("Seeded %<employees>d employees, %<lines>d salary history lines, %<cycles>d review cycles " \
            "with %<batches>d past rule sets, and %<reviews>d performance reviews in %<seconds>.1fs",
            employees: result[:employees], lines: result[:salary_lines], cycles: result[:review_cycles],
            batches: result[:raise_rule_batches], reviews: result[:performance_reviews], seconds:)
