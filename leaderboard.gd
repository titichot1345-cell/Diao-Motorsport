extends PanelContainer

var inputs := PackedByteArray()
var eligible := true
var request := HTTPRequest.new()
var rows := Label.new()
var submit := Button.new()
var refresh := Button.new()
var pending := false
var endpoint := "http://127.0.0.1:8787/api/oval-gt3-v1"

func _ready() -> void:
	hide()
	set_anchors_preset(Control.PRESET_CENTER)
	grow_horizontal = Control.GROW_DIRECTION_BOTH
	grow_vertical = Control.GROW_DIRECTION_BOTH
	if OS.has_feature("web"):
		endpoint = str(JavaScriptBridge.eval("window.location.origin", true)) + "/api/oval-gt3-v1"
	var layout := VBoxContainer.new()
	add_child(layout)
	var title := Label.new()
	title.text = "  OVAL   /   GT3     •     TOP 5   "
	title.modulate = Color("#65efad")
	layout.add_child(title)
	layout.add_child(rows)
	var actions := HBoxContainer.new()
	layout.add_child(actions)
	for button in [refresh, submit]:
		actions.add_child(button)
		button.custom_minimum_size = Vector2(146, 48)
		button.focus_mode = Control.FOCUS_NONE
	refresh.text = "View rankings"
	submit.text = "Share run"
	refresh.pressed.connect(fetch.bind(false))
	submit.pressed.connect(fetch.bind(true))
	add_child(request)
	request.timeout = 10
	request.body_size_limit = 4096
	request.request_completed.connect(completed)

func record(steer: float, throttle: float, brake: float) -> void:
	if inputs.size() >= 36000:
		eligible = false
	if eligible:
		inputs.append(66 + int(steer) + 3 * int(throttle) + 6 * int(brake))

func finish_run() -> void:
	rows.text = " Share inputs to rank your best lap " if eligible else " Local only • reset or over 10 min "
	submit.disabled = not eligible
	show()
	reset_size()

func restart() -> void:
	request.cancel_request()
	refresh.disabled = false
	hide()
	inputs.clear()
	eligible = true

func driver_key() -> String:
	const FILE := "user://oval-driver.key"
	var key := FileAccess.get_file_as_string(FILE) if FileAccess.file_exists(FILE) else ""
	if key.length() != 64:
		key = Crypto.new().generate_random_bytes(32).hex_encode()
		var file := FileAccess.open(FILE, FileAccess.WRITE)
		if file:
			file.store_string(key)
	return key

func fetch(upload: bool) -> void:
	if upload and not eligible:
		return
	pending = upload
	refresh.disabled = true
	submit.disabled = true
	rows.text = " Checking run..." if upload else " Loading..."
	var error: Error
	if upload:
		var body := JSON.stringify({"key":driver_key(), "inputs":inputs.get_string_from_ascii()})
		error = request.request(endpoint, ["Content-Type: application/json"], HTTPClient.METHOD_POST, body)
	else:
		error = request.request(endpoint)
	if error != OK:
		completed(-1, 0, [], PackedByteArray())

func completed(result: int, status: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
	refresh.disabled = false
	submit.disabled = not eligible
	rows.text = " Offline • retry when connected "
	if status == 422:
		rows.text = " Replay could not be verified "
	if result != HTTPRequest.RESULT_SUCCESS or status != 200:
		return
	var data = JSON.parse_string(body.get_string_from_utf8())
	if not data is Array or data.size() > 5:
		return
	var lines := PackedStringArray()
	if pending:
		lines.append(" Verified • fastest lap kept ")
	for entry in data:
		if not entry is Dictionary or not str(entry.get("tag","")).is_valid_hex_number(false) or not str(entry.get("ms","")).is_valid_float() or not str(entry.get("place","")).is_valid_float():
			return
		lines.append("  %d     %s      %.3f s  " % [int(entry.place), str(entry.tag).left(8), float(entry.ms)/1000])
	rows.text = " No times yet " if lines.is_empty() else "\n".join(lines)
	reset_size()
