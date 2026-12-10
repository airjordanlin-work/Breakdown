# Move classification (PROPOSED)

Status: PROPOSED. Only br_01 ("Cross step", toprock) is confirmed by Jordan. Everything else below is a guess from measured posture and needs a human to confirm by watching the preview.

Numbers come from `backend/scripts/classify_moves.py`, output in `docs/benchmarks/move_classification.csv`.

## What the data can and cannot say

The AIST++ break clips have no move names. The file name (for example `mBR1_ch09`) is the music track and choreography number, not a move. Skeleton posture can separate the broad categories reliably: standing, hands on the floor, and upside down. It cannot reliably name the exact move (six-step vs. CC vs. kick-out), so the names below are marked as candidates only.

Measures (all from the 3 second reference clip):

- inverted: share of frames with the head below the hips
- hands_low: share of frames with a wrist within 0.8 hip-widths of the lowest ankle
- floor: share of frames with the hips near the lowest body point
- power: average wrist and ankle speed in hip-widths per second

## Proposed table

| Move | inverted | hands_low | floor | Dance type | Kid-friendly name (proposed) | Confidence | Confirm? |
|---|---|---|---|---|---|---|---|
| br_01 | 0.00 | 0.00 | 0.00 | Toprock | Cross step | Confirmed | No |
| br_03 | 0.00 | 0.00 | 0.00 | Toprock | Toprock groove | High on type | Yes, name |
| br_05 | 0.00 | 0.00 | 0.00 | Toprock | Toprock turn | High on type | Yes, name |
| br_06 | 0.00 | 0.00 | 0.00 | Toprock | Toprock step | High on type | Yes, name |
| br_07 | 0.12 | 0.10 | 0.00 | Toprock into a drop | Drop and go | Medium | Yes |
| br_08 | 0.28 | 1.00 | 0.45 | Floor transition (footwork into a freeze or hand plant) | Down to the floor | Medium | Yes |
| br_09 | 0.00 | 1.00 | 0.63 | Footwork | Floor steps (six-step candidate) | High on type, low on exact move | Yes, name |
| br_10 | 0.97 | 1.00 | 0.00 | Freeze (upside-down, hands down) | Freeze | Medium on type | Yes |
| br_11 | 0.00 | 0.00 | 0.00 | Toprock | Toprock spin step | High on type | Yes, name |

Notes:

- br_05 and br_11 move faster (power 7.3 and 7.4) and turn more than the other toprock clips. br_01 is the only one with a confirmed name.
- br_10 is upside down for nearly the whole clip with both hands down. That fits a freeze or hold, but a handstand or head-based hold looks the same in the skeleton data. Watch it to decide.
- No clip looks like a power move (continuous spinning or repeated flips). None is classified as power.
- t_pose is a calibration pose and stays hidden.

## Suggested next step (not done here)

Once Jordan confirms, set `display_name` and a new optional `dance_type` field in each `*_meta.json`, and let the move library group by type. No app behavior changed in this PR.
