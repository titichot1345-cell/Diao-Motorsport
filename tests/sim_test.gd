extends SceneTree

const Sim = preload("res://race_sim.gd")
var failures := 0
func check(success: bool, name: String) -> void:
	if success:
		print("PASS ",name)
	else:
		printerr("FAIL ",name)
		failures += 1

func _initialize() -> void:
	var d := Sim.Driver.new()
	Sim.place(d,0.0,-2.0)
	for n in range(120):
		Sim.simulate(d,0.0,1.0,0.0,1.0/60.0)
	check(d.speed > 10.0 and d.fuel_litres < 65.0,"accelerate and consume fuel")
	var before := d.speed
	for n in range(60):
		Sim.simulate(d,0.0,0.0,1.0,1.0/60.0)
	check(d.speed < before,"braking")
	Sim.place(d,0.0,0.0)
	d.speed = 12.0
	var yaw := d.heading
	Sim.simulate(d,-1.0,0.0,0.0,1.0/60.0)
	check(d.heading < yaw,"right input turns negative yaw (right relative to forward +Z)")
	d.next_gate = 1
	var gate := Sim.track_point(PI/2)
	var dir := Sim.tangent(PI/2)
	d.previous_location = gate+dir
	d.location = gate-dir
	Sim.advance_checkpoint(d)
	check(d.next_gate == 1,"reverse checkpoint rejected")
	var side := Sim.track_normal(PI/2)*12.0
	d.previous_location = gate-dir+side
	d.location = gate+dir+side
	Sim.advance_checkpoint(d)
	check(d.next_gate == 1,"off-track checkpoint rejected")
	d.lap_elapsed = 10.0
	for j in [1,2,3,0]:
		gate = Sim.track_point(j*TAU/4)
		dir = Sim.tangent(j*TAU/4)
		d.previous_location = gate-dir
		d.location = gate+dir
		Sim.advance_checkpoint(d)
	check(d.laps == 1 and d.next_gate == 1 and d.best_lap == 10.0,"ordered checkpoint lap and timing")
	d.next_gate = 3
	Sim.reset_car(d,-2.0)
	check(d.next_gate == 3 and d.speed == 0.0,"reset retains race progress")
	var ai := Sim.Driver.new()
	Sim.place(ai,0.045,2.0)
	for n in range(60*120):
		Sim.drive_ai(ai,2.0,1.0/60.0)
	check(ai.laps >= 3,"AI completes at least three laps in 120 simulated seconds")
	check(ai.tyre_wear > 0.0 and ai.gear >= 1,"tyre wear and gear updates")
	print("GT3_SIM_TESTS failures=",failures)
	quit(failures)
