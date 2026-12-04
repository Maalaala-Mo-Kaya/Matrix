# Backlog: deactivating a room offers to reschedule its blocks (not built)

Requested 2026-12-04. Today a room deactivation only shows a notice, and existing slots keep the room until the next Re-Generate (flowchart 17). Follow the Faculty Departure pattern (flowchart 16) for rooms too.

Wanted behaviour
- Before a room is deactivated, the user must pick an option, as in Faculty Departure:
  - Cancel: the room stays active.
  - Reschedule affected blocks: move each affected slot to another available room, then deactivate.
  - Deactivate only: slots lose the room and go to Problem Reports (like the building delete, `room_removal.py`).
- Rescheduling must respect each block's shift (AM or PM, or its custom times): same day and time, no new time is invented. The new room must be active, of the subject's room type, big enough for the headcount, free at that time (also as a standby room) and fit the priority rules.
- Slots that find no room are logged in the Exception Panel (reason No Room Available) so nothing is lost silently.
- Locked slots follow the same rule; the new room is a change to a locked slot, so the user sees it in the confirmation.
- No full Re-Generate of the term is needed (the point of the request, same as the teacher fix).

Open points for later
- Scope of the affected slots: workspace term only, or every live term (teacher departure uses all live terms).
- A chooser per slot, or one automatic pass (smallest room that fits, as in the engine).
- Same pattern for other config changes (room type or capacity edits, building and priority-rule changes).
- Flowchart pages 17 (and a new sub-page like 16) must be drawn first.
