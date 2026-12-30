extends Node3D

const Sim = preload("res://race_sim.gd")
const LONG_RADIUS := Sim.LONG_RADIUS
const ROAD_HALF_WIDTH := Sim.ROAD_HALF_WIDTH
const SEGMENTS := 128
const RACE_LAPS := Sim.RACE_LAPS

var board := preload("res://leaderboard.gd").new()
var player := Sim.Driver.new()
var rival := Sim.Driver.new()
var original_model: PackedScene

var chase: Camera3D
var hud: Label
var race_time := 0.0
var finished := false
var tick := 0
var smoke := false
var touches: Dictionary = {}
var controls: Array[Button] = []

func track_point(angle: float) -> Vector3:
	return Sim.track_point(angle)

func track_normal(angle: float) -> Vector3:
	return Sim.track_normal(angle)

func material(color: Color) -> StandardMaterial3D:
	var result := StandardMaterial3D.new()
	result.albedo_color = color
	return result

func box(parent: Node3D, size: Vector3, center: Vector3, surface: Material) -> void:
	var instance := MeshInstance3D.new()
	var geometry := BoxMesh.new()
	geometry.size = size
	instance.mesh = geometry
	instance.material_override = surface
	parent.add_child(instance)
	instance.position = center

func build_track() -> void:
	box(self, Vector3(230, 0.2, 160), Vector3(0, -0.14, 0), material(Color("#315943")))
	var strip := SurfaceTool.new()
	strip.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(SEGMENTS):
		var a := TAU * i / SEGMENTS
		var b := TAU * (i + 1) / SEGMENTS
		var left := track_point(a) - track_normal(a) * ROAD_HALF_WIDTH
		var right := track_point(a) + track_normal(a) * ROAD_HALF_WIDTH
		var next_left := track_point(b) - track_normal(b) * ROAD_HALF_WIDTH
		var next_right := track_point(b) + track_normal(b) * ROAD_HALF_WIDTH
		for point: Vector3 in [left, next_left, right, right, next_left, next_right]:
			strip.set_normal(Vector3.UP)
			strip.add_vertex(point)
	var road := MeshInstance3D.new()
	road.mesh = strip.commit()
	var asphalt := material(Color("#252a31"))
	asphalt.cull_mode = BaseMaterial3D.CULL_DISABLED
	road.material_override = asphalt
	add_child(road)
	var paint := material(Color("#f2efe7"))
	for i in range(12):
		if i % 2 == 0:
			box(self, Vector3(1, 0.025, 0.8), Vector3(LONG_RADIUS - 5.5 + i, 0.015, 0), paint)

func build_car(color: Color) -> Node3D:
	var body := Node3D.new()
	add_child(body)
	var model := original_model.instantiate() as Node3D
	body.add_child(model)
	# A feathered contact patch keeps the underbody grounded on the flat track.
	var shade := MeshInstance3D.new()
	var patch := PlaneMesh.new()
	patch.size = Vector2(2.85, 5.95)
	var ramp := Gradient.new()
	ramp.offsets = PackedFloat32Array([0.0, 0.57, 1.0])
	ramp.colors = PackedColorArray([Color(0,0,0,0.83), Color(0,0,0,0.66), Color.TRANSPARENT])
	var mask := GradientTexture2D.new()
	mask.gradient = ramp
	mask.fill = GradientTexture2D.FILL_RADIAL
	mask.fill_from = Vector2(0.5, 0.5)
	mask.fill_to = Vector2(1.0, 0.5)
	var shade_material := StandardMaterial3D.new()
	shade_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	shade_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	shade_material.albedo_texture = mask
	patch.material = shade_material
	shade.mesh = patch
	shade.position.y = 0.035
	body.add_child(shade)
	tint_body(model, color)
	return body

func tint_body(node: Node, color: Color) -> void:
	if node is MeshInstance3D:
		var mesh_node := node as MeshInstance3D
		if mesh_node.mesh != null:
			for i in range(mesh_node.mesh.get_surface_count()):
				var surface := mesh_node.mesh.surface_get_material(i)
				if surface != null and surface.resource_name == "Fang Lime":
					var copy := surface.duplicate() as StandardMaterial3D
					copy.albedo_color = color
					copy.roughness = 0.22
					copy.metallic = 0.24
					mesh_node.set_surface_override_material(i,copy)
	for child in node.get_children():
		tint_body(child,color)

func place(driver: Sim.Driver, angle: float, lane: float) -> void:
	Sim.place(driver,angle,lane)
	show_driver(driver)

func show_driver(driver: Sim.Driver) -> void:
	driver.visual.position = driver.location
	driver.visual.rotation.y = driver.heading + PI

func _ready() -> void:
	smoke = "--smoke" in OS.get_cmdline_user_args()
	# Exported projects contain imported PackedScenes; direct headless source runs can decode GLB.
	const MODEL_PATH := "res://assets/gt3_prototype.glb"
	if ResourceLoader.exists(MODEL_PATH, "PackedScene"):
		original_model = load(MODEL_PATH) as PackedScene
	else:
		var doc := GLTFDocument.new()
		var state := GLTFState.new()
		assert(doc.append_from_file(MODEL_PATH,state) == OK)
		original_model = PackedScene.new()
		var original := doc.generate_scene(state)
		assert(original != null)
		assert(original_model.pack(original) == OK)
		original.free()
	assert(original_model != null)
	build_track()
	var sun := DirectionalLight3D.new()
	add_child(sun)
	sun.rotation_degrees = Vector3(-55, -25, 0)
	sun.light_energy = 1.4
	player.visual = build_car(Color("#65ef12"))
	rival.visual = build_car(Color("#ef6840"))
	player.visual.set_meta("car_role","player")
	rival.visual.set_meta("car_role","rival")
	place(player, 0.0, -2.0)
	place(rival, 0.045, 2.0)
	chase = Camera3D.new()
	chase.current = true
	chase.keep_aspect = Camera3D.KEEP_HEIGHT
	chase.fov = 70.0
	# Keep shaded geometry visible all the way to the edge on wider displays.
	var daylight := Environment.new()
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color("#407bb7")
	sky_material.sky_horizon_color = Color("#dce8ee")
	sky_material.ground_horizon_color = Color("#acbcc6")
	sky_material.ground_bottom_color = Color("#222933")
	var sky := Sky.new()
	sky.sky_material = sky_material
	daylight.sky = sky
	daylight.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	daylight.background_mode = Environment.BG_SKY
	daylight.background_color = Color("#698da8")
	daylight.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	daylight.ambient_light_color = Color("#ccddee")
	daylight.ambient_light_energy = 0.55
	chase.environment = daylight
	add_child(chase)
	var interface := CanvasLayer.new()
	add_child(interface)
	hud = Label.new()
	hud.position = Vector2(20, 16)
	hud.add_theme_font_size_override("font_size", 22)
	interface.add_child(hud)
	interface.add_child(board)
	var panel := Control.new()
	interface.add_child(panel)
	panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for caption in ["LEFT", "RIGHT", "GAS", "BRAKE", "RESET"]:
		var button := Button.new()
		button.text = caption
		button.focus_mode = Control.FOCUS_NONE
		button.mouse_filter = Control.MOUSE_FILTER_IGNORE
		button.add_theme_font_size_override("font_size", 21)
		var style := StyleBoxFlat.new()
		style.bg_color = Color("#ce101c28")
		style.set_corner_radius_all(18)
		style.set_border_width_all(2)
		style.border_color = Color("#57ddcc") if caption != "BRAKE" else Color("#ff9165")
		button.add_theme_stylebox_override("normal", style)
		panel.add_child(button)
		controls.append(button)
	panel.resized.connect(layout_controls.bind(panel))
	layout_controls(panel)
	update_camera(1.0)

func layout_controls(panel: Control) -> void:
	var w := panel.size.x
	var h := panel.size.y
	var width := minf(138.0, w * 0.185)
	var height := minf(112.0, h * 0.24)
	touches.clear()
	var safe := Vector4.ZERO
	if OS.has_feature("web"):
		var raw = JavaScriptBridge.eval("window.diaoInsets ? window.diaoInsets() : '0,0,0,0'", true)
		if raw is String:
			var values := str(raw).split_floats(",")
			if values.size() == 4:
				var units := w / maxf(1.0, float(JavaScriptBridge.eval("window.innerWidth", true)))
				safe = Vector4(values[0], values[1], values[2], values[3]) * units
	var margin := maxf(w * 0.045, maxf(safe.x, safe.z) + 12.0)
	hud.position = Vector2(maxf(20, safe.x + 12), maxf(16, safe.y + 8))
	width = minf(width, (w - 2 * margin - 48) / 4)
	var row := h - height - maxf(h * 0.06, safe.w + 12)
	var positions := [margin, margin + width + 12, w - margin - width, w - margin - 2 * width - 12]
	for i in range(4):
		controls[i].size = Vector2(width, height)
		controls[i].position = Vector2(positions[i], row)
	controls[4].size = Vector2(108, 56)
	controls[4].position = Vector2(w - margin - 108, maxf(20, safe.y + 8))

func map_touch(index: int, position: Vector2, pressed: bool) -> void:
	touches.erase(index)
	if pressed and finished and index >= 0:
		for button in [board.refresh, board.submit]:
			if button.get_global_rect().has_point(position):
				if not button.disabled:
					button.pressed.emit()
				return
	if not pressed:
		return
	for i in range(controls.size()):
		if controls[i].get_global_rect().has_point(position):
			if i == 4:
				reset_player()
			else:
				touches[index] = i
			return

func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		map_touch(event.index,event.position,event.pressed)
	elif event is InputEventScreenDrag:
		if touches.has(event.index):
			var side := 0 if touches[event.index] < 2 else 2
			for i in range(side, side + 2):
				if controls[i].get_global_rect().has_point(event.position):
					touches[event.index] = i
					return
			if absf(event.position.y - controls[side].get_global_rect().get_center().y) > 80:
				touches.erase(event.index)
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		map_touch(-1,event.position,event.pressed)
	elif event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_R:
		reset_player()

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		touches.clear()

func reset_player() -> void:
	if finished:
		board.restart()
		player = Sim.Driver.new()
		rival = Sim.Driver.new()
		for child in get_children():
			if child is Node3D and child.has_meta("car_role"):
				if child.get_meta("car_role") == "player":
					player.visual = child
				else:
					rival.visual = child
		place(player,0.0,-2.0)
		place(rival,0.045,2.0)
		race_time = 0.0
		finished = false
	else:
		board.eligible = false
		Sim.reset_car(player,-2.0)

func control(key: Key, alternate: Key, button: int) -> bool:
	return Input.is_physical_key_pressed(key) or Input.is_physical_key_pressed(alternate) or button in touches.values()

func update_camera(weight: float) -> void:
	var direction := Vector3(sin(player.heading), 0, cos(player.heading))
	chase.position = chase.position.lerp(player.location - direction * 7.25 + Vector3.UP * 3.45, weight)
	chase.look_at(player.location + direction * 4.2 + Vector3.UP * 0.75, Vector3.UP)

func _physics_process(delta: float) -> void:
	tick += 1
	for i in range(4):
		controls[i].modulate = Color(1.5, 2.2, 2.0) if i in touches.values() else Color.WHITE
	if OS.has_feature("web") and tick == 5:
		print("DIAO_READY")
	if OS.has_feature("web") and tick % 30 == 0 and not has_meta("touch_verified") and player.speed > 0.5 and touches.size() >= 2:
		set_meta("touch_verified", true)
		print("DIAO_MULTITOUCH_DRIVE")
	if not finished:
		race_time += delta
		var steer := float(control(KEY_LEFT, KEY_A, 0)) - float(control(KEY_RIGHT, KEY_D, 1))
		var throttle := float(smoke or control(KEY_UP, KEY_W, 2))
		var brake := float(control(KEY_DOWN, KEY_S, 3))
		board.record(steer, throttle, brake)
		Sim.simulate(player, steer, throttle, brake, delta)
		Sim.drive_ai(rival,2.0,delta)
		finished = player.laps >= RACE_LAPS
		if finished:
			board.finish_run()
	show_driver(player)
	show_driver(rival)
	update_camera(1.0 - exp(-7.0 * delta))
	hud.text = "DIAO  /  GT3\n%03d km/h   G%d   %s   %.1f s\nFuel %.1f L   Tyres %.0f%%   Best %s" % [
		roundi(player.speed * 3.6), player.gear,
		"FINISH" if finished else "Lap %d/%d" % [player.laps + 1, RACE_LAPS],
		race_time, player.fuel_litres, 100.0 * (1.0-player.tyre_wear),
		"--" if is_inf(player.best_lap) else "%.2f" % player.best_lap,
	]
	if smoke and tick == 90:
		var moved := player.location.distance_to(track_point(0.0)) > 3.0
		var rival_moved := rival.location.distance_to(track_point(0.045)) > 3.0
		if not moved or not rival_moved or not chase.current:
			push_error("GT3 smoke failed: player, rival, or camera did not initialize")
			get_tree().quit(1)
			return
		print("GT3_SMOKE_OK ticks=", tick)
		get_tree().quit()
