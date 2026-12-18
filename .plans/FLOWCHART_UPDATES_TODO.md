# Flowchart updates to make later

Source: `.plans/FLOWCHART_VS_SYSTEM.md` (2026-12-04). Edit `Sched_Matrix_Process_Flowcharts.drawio` once the system gaps are done.

1. Pages 06-13, 17: "Delete" archives the row (ADR-M07); Buildings, Departments, Courses, Subjects, Rooms ask the user to type the item name to confirm.
2. Page 06 Buildings: delete is no longer blocked by rooms; rooms and priority rules are archived with it, their slots become "No Room Available" problems, a finalized term is un-finalized; re-creating the building restores its rooms.
3. All config pages: re-creating an inactive or deleted item restores it ("Restored X") instead of "already exists".
4. Pages 14, 15A and every export/import: CSV or formatted Excel (.xlsx), format picker first.
5. Page 04: Password & Security tab moved to /settings (page 24).
6. Pages 14, 15A: staging is kept in the browser, not as a server batch. DECIDED 2026-12-04: keep browser staging, change the flowchart.
   - Verified: the unfinished batch lives only in `localStorage` (`matrix.staging.curriculum`, `matrix.staging.faculty`), written after every edit and removed on Save, Cancel or when empty. The server stores nothing: it only re-checks the rows (`bulkCheck`, ~250 ms after each edit) and writes on Confirm & Save in one transaction. No staging table or endpoint exists.
   - Flowchart edits: replace "write to staging as one new batch" with "keep the rows in this browser"; "resumed when opened again" becomes "resumed in the same browser"; "delete the saved staging batch" becomes "clear the browser copy"; note that clearing site data or using another device loses the batch.
7. Page 14: prospectus image/OCR is future work (CSV/Excel only now).
8. Page 16: edges verified 2026-12-04 - the flowchart is right and needs no edit (Option A = unassign every slot, Option B = overwrite confirmation, unassign only locked slots of the active term and all future-term slots, then Re-Generate). The SYSTEM differs for Option B: see FLOWCHART_VS_SYSTEM.md section E.
9. Wording: align messages with the system where the system wording stays (see FLOWCHART_VS_SYSTEM.md B6, B7, B11).
10. Wording (decided 2026-12-04, see FLOWCHART_VS_SYSTEM.md F): page 17 room CSV "No generated schedule found for selection (E5.1)" and E5.2 text as on page 23; "CSV/Excel export complete: file"; per-field required messages; drop "Select an entity" message (placeholder + disabled Preview); archived text "This term is archived and read-only." on pages 18, 22, 23.

## Status 2026-12-18

Done in `Sched_Matrix_Process_Flowcharts.drawio` (copied to `.docs/Flowchart/`), as "Later changes *" notes and text edits, no new shapes except where noted:
- Items 1, 3 (delete archives, restore on create, typed-name confirm): notes on pages 05A, 06, 08, 09, 10, 11, 13, 15, 17, 17A.
- Item 2 (Buildings): page 06 now follows Yes to a notice, then Delete; the rooms and rules are archived with it.
- Item 4 (CSV or Excel): notes on pages 12, 15, 17, 23 and the download boxes.
- Item 6 (staging in the browser): pages 14 and 15A, boxes, requests and notes.
- Item 7 is obsolete: the prospectus photo reader is built (page 14 note).
- Also: page 03 navigation and account menu, page 24 entry point, page 11 Tree view, page 22 drag-to-move and room timeline.
Not done: item 9 wording alignment (B6, B7, B11) and item 10.
- 2026-12-18 (later): the Dashboard is drawn as steps on page 03 (term overview, readiness check with its decision, next step; Problem Reports and Settings added to the navigation). The Master Schedule / Schedule grid is a new page, 26 SCHEDULE VIEWER, linked from pages 18 and 22.
