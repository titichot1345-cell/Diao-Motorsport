extends RefCounted
## Deterministic single-track prototype dynamics; SI units, fixed physics tick.

const LONG_RADIUS := 75.0
const SHORT_RADIUS := 42.0
const ROAD_HALF_WIDTH := 6.0
const RACE_LAPS := 3

class Driver extends RefCounted:
	var visual: Node3D
	var location := Vector3.ZERO
	var heading := 0.0
	var speed := 0.0
	var next_gate := 1
	var laps := 0
	var previous_location := Vector3.ZERO
	var fuel_litres := 65.0
	var tyre_wear := 0.0
	var lap_elapsed := 0.0
	var best_lap := INF
	var last_lap := 0.0
	var gear := 1

static func track_point(angle: float) -> Vector3:
	return Vector3(LONG_RADIUS * cos(angle), 0.0, SHORT_RADIUS * sin(angle))

static func tangent(angle: float) -> Vector3:
	return Vector3(-LONG_RADIUS * sin(angle), 0.0, SHORT_RADIUS * cos(angle)).normalized()

static func track_normal(angle: float) -> Vector3:
	var direction := tangent(angle)
	return Vector3(direction.z, 0.0, -direction.x)

static func angle_at(point: Vector3) -> float:
	return atan2(point.z / SHORT_RADIUS, point.x / LONG_RADIUS)

static func place(driver: Driver, angle: float, lane: float) -> void:
	driver.location = track_point(angle) + track_normal(angle) * lane
	driver.previous_location = driver.location
	var direction := tangent(angle)
	driver.heading = atan2(direction.x, direction.z)
	driver.speed = 0.0

static func advance_checkpoint(driver: Driver) -> void:
	var angle := float(driver.next_gate) * TAU / 4.0
	var center := track_point(angle)
	var direction := tangent(angle)
	var before := (driver.previous_location - center).dot(direction)
	var after := (driver.location - center).dot(direction)
	if before < 0.0 and after >= 0.0:
		var crossing := driver.previous_location.lerp(driver.location, -before / (after - before))
		if absf((crossing - center).dot(track_normal(angle))) <= ROAD_HALF_WIDTH:
			if driver.next_gate == 0:
				driver.laps += 1
				driver.last_lap = driver.lap_elapsed
				driver.best_lap = minf(driver.last_lap, driver.best_lap)
				driver.lap_elapsed = 0.0
			driver.next_gate = (driver.next_gate + 1) % 4

static func simulate(driver: Driver, steer: float, throttle: float, brake: float, delta: float) -> void:
	driver.previous_location = driver.location
	var angle := angle_at(driver.location)
	var on_road := driver.location.distance_to(track_point(angle)) <= ROAD_HALF_WIDTH
	var drag := 0.0045 * driver.speed * driver.speed + (0.7 if on_road else 5.0)
	var drive := clampf(throttle,0.0,1.0) if driver.fuel_litres > 0.0 else 0.0
	var grip := 1.0 - 0.25 * driver.tyre_wear
	driver.speed = clampf(driver.speed + (drive * 10.2 - clampf(brake,0.0,1.0) * 19.0 * grip - drag) * delta, 0.0, 62.0)
	# Positive internal yaw rotates towards +X; player UI maps right to negative yaw.
	var curvature := (0.19 if on_road else 0.10) * grip
	var turn_rate := minf(curvature * driver.speed, 1.4 / (1.0 + driver.speed / 30.0))
	driver.heading = wrapf(driver.heading + clampf(steer,-1.0,1.0) * turn_rate * delta,-PI,PI)
	driver.location += Vector3(sin(driver.heading), 0.0, cos(driver.heading)) * driver.speed * delta
	driver.fuel_litres = maxf(0.0, driver.fuel_litres - (0.001 + drive * 0.013) * delta)
	driver.tyre_wear = clampf(driver.tyre_wear + (absf(steer) * driver.speed * 0.000011 + brake * 0.0001) * delta,0.0,1.0)
	driver.gear = clampi(1 + floori(driver.speed / 10.0),1,6)
	driver.lap_elapsed += delta
	advance_checkpoint(driver)

static func drive_ai(driver: Driver, lane: float, delta: float) -> void:
	var aim := angle_at(driver.location) + 0.20
	var target := track_point(aim) + track_normal(aim) * lane - driver.location
	var difference := wrapf(atan2(target.x, target.z) - driver.heading, -PI, PI)
	var desired_speed := 19.0 - minf(absf(difference) * 7.0, 8.0)
	simulate(driver, clampf(difference * 2.8, -1.0, 1.0),
		clampf((desired_speed - driver.speed) * 0.30, 0.0, 1.0),
		clampf((driver.speed - desired_speed) * 0.18, 0.0, 1.0), delta)

static func reset_car(driver: Driver, lane: float) -> void:
	place(driver, float(posmod(driver.next_gate - 1,4)) * TAU / 4.0 + 0.045,lane)
