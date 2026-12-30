extends SceneTree
const Sim = preload("res://race_sim.gd")

func _initialize() -> void:
	var driver := Sim.Driver.new()
	Sim.place(driver, 0.0, -2.0)
	var inputs := ""
	for i in 36000:
		var target := Sim.track_point(Sim.angle_at(driver.location) + 0.20) - driver.location
		var diff := wrapf(atan2(target.x, target.z) - driver.heading, -PI, PI)
		var steer := signf(diff) if absf(diff) > 0.02 else 0.0
		var throttle := float(driver.speed < 15)
		Sim.simulate(driver, steer, throttle, 0, 1.0 / 60)
		inputs += String.chr(66 + int(steer) + 3 * int(throttle))
		if driver.laps == Sim.RACE_LAPS:
			print("RUN=", inputs)
			print("TIME=", roundi(driver.best_lap * 1000))
			quit()
			return
	quit(1)
