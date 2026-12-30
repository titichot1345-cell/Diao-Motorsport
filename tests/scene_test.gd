extends SceneTree
var failures := 0
func check(value: bool, name: String) -> void:
	if value:
		print("PASS ",name)
	else:
		printerr("FAIL ",name)
		failures += 1

func _initialize() -> void:
	call_deferred("run_test")

func run_test() -> void:
	var world = load("res://race.tscn").instantiate()
	root.add_child(world)
	await process_frame
	await process_frame
	check(world.player.visual.find_children("*","MeshInstance3D",true,false).size() >= 5,"original Blender model has visible submeshes")
	check(world.rival.visual.find_children("*","MeshInstance3D",true,false).size() >= 5,"AI model instantiated")
	check(world.chase.current and world.hud.text.contains("GT3"),"camera and HUD")
	check(world.controls.size() == 5,"mobile controls initialized")
	var left: Rect2 = world.controls[0].get_global_rect()
	var throttle: Rect2 = world.controls[2].get_global_rect()
	check(left.size.x > 0 and throttle.size.x > 0,"mobile layout contains hit targets")
	world.map_touch(10,left.get_center(),true)
	world.map_touch(11,throttle.get_center(),true)
	check(world.control(KEY_A,KEY_LEFT,0) and world.control(KEY_W,KEY_UP,2),"two independent simultaneous touches")
	for i in range(30):
		await physics_frame
	check(world.player.speed > 1.0,"touch throttle accelerates scene")
	world.map_touch(11,throttle.get_center(),false)
	world.map_touch(10,left.get_center(),false)
	check(world.touches.is_empty(),"touch release clears state")
	world.player.laps = 3
	await physics_frame
	await physics_frame
	check(world.finished and world.hud.text.contains("FINISH"),"race finishes and HUD updates")
	world.reset_player()
	await physics_frame
	check(not world.finished and world.player.laps == 0,"restart resets completed race")
	print("GT3_SCENE_TESTS failures=",failures)
	quit(failures)
