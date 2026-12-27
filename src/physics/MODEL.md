# Phase 1 vehicle model

Original planar solver for the playable prototype. Parameters are **estimated**. The car is not correlated to a real chassis.

## Clock and units

- Fixed tick: 120 Hz
- SI units: m, s, kg, rad, N
- Heading `0` rad points along `+x`. Positive heading is counter-clockwise.

## Forces

- Automatic 6-speed gearbox with an estimated torque curve
- Longitudinal drive and brake, quadratic drag, rolling resistance
- Bicycle-model slip angles and linear cornering stiffness, clipped to a surface-dependent friction circle
- Surface grip: asphalt, kerb, grass
- Barrier response projects the car back inside the track envelope and damps outward velocity

## Limits

No suspension, tyre temperature, or ABS. Combined slip is a friction-circle clip, not a full Pacejka model. Phase 2 adds estimated downforce as extra vertical load and per-car tyre grip. Parameters remain estimated or estimated-fictional; they are not correlated homologation values.
