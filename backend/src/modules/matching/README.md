# Matching

The matching module compares active lost/found declarations and stores
proposals in `Correspondance`. Run the worker with `npm run worker` from
`backend/`; it checks for new or modified active declarations at the configured
polling interval. Administrators can queue one declaration or all active
declarations through `POST /api/admin/matches/run/:declarationId` and
`POST /api/admin/matches/run`.

Scores use the configured criteria weights and minimum score from the singleton
`MatchingSettings` document. The defaults are semantic 45, category 15,
attributes 15, date 10, location 10 and profile 5, with a minimum score of 55
and high-confidence threshold of 80. If the Python NLP service is unavailable,
the semantic criterion is omitted and the remaining available criteria are
rescaled. The response includes `degradedCriteria` to indicate this fallback.

When a matching conflict is detected, each involved declarant receives an
automatic request for additional information. Once all requested participants
have replied, the backend recalculates the scores automatically. An equal-
score conflict is closed only when recalculation produces one best candidate
above the configured minimum score; its correspondence returns to `PROPOSEE`
so declarants can still make the normal decision. A score never validates or
rejects ownership. Correspondences falling below the minimum score are set to
`ANNULEE` and participants and administrators are notified. If no candidates
remain above the threshold, the conflict closes automatically. Persistent ties
and user disagreements with viable scores remain open and notify participants
and administrators for review.
Conflict notifications are included in `GET /api/matches/notifications`; an
information-request notification contains the conflict `referenceId` and its
`informationId` for the participant response endpoint.

For a match response, either both declarants accept, or one accepts while the
other is uncertain, to open the conversation. The uncertain declarant must
subsequently choose `ACCEPTEE` or `REFUSEE` before submitting a final decision.
An uncertain response awaiting the other declarant is represented by the
correspondence status `INCERTAINE`. A lost-item declarant refusing while the
found-item declarant remains uncertain cancels that correspondence.

The matches API also exposes participant notifications, administrator match
listing/status/archive/stats/settings endpoints, and conflict listing and
closure. When both declarants confirm a correspondence, it becomes `VALIDEE`,
the resolution is marked `RESOLUE`, and competing open correspondences sharing
either declaration are cancelled and their participants notified. The
declarations become `MATCH_FOUND`; no physical handover or administrator
approval is recorded.
