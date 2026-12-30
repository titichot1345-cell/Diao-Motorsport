extends SceneTree

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var board := preload("res://leaderboard.gd").new()
	root.add_child(board)
	board.record(-1, 1, 0)
	board.record(1, 0, 1)
	assert(board.inputs.get_string_from_ascii() == "DI")
	board.eligible = false
	board.finish_run()
	assert(board.submit.disabled)
	board.restart()
	assert(not board.visible and board.inputs.is_empty() and board.eligible)
	board.finish_run()
	board.endpoint = "http://127.0.0.1:1/api/oval-gt3-v1"
	board.fetch(false)
	if board.refresh.disabled:
		await board.request.request_completed
	assert(board.rows.text.contains("Offline") and not board.submit.disabled)
	print("PASS encoding, reset exclusion, restart and offline retry")
	quit()
