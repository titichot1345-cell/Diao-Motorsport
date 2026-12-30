extends SceneTree
const Sim = preload("res://race_sim.gd")

func _initialize() -> void:
	var inputs := OS.read_string_from_stdin(37000).strip_edges()
	var driver := Sim.Driver.new()
	Sim.place(driver, 0.0, -2.0)
	for i in inputs.length():
		var code := inputs.unicode_at(i) - 65
		if code < 0 or code >= 12 or driver.laps >= Sim.RACE_LAPS:
			quit(1)
			return
		Sim.simulate(driver, code % 3 - 1, int(code / 3) % 2, int(code / 6), 1.0 / 60.0)
	if driver.laps == Sim.RACE_LAPS:
		print("BEST_MS=", roundi(driver.best_lap * 1000))
	quit()
