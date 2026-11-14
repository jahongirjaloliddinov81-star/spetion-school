# How class position is calculated

The formula is deliberately simple so students, parents and teachers can check it.

1. **Every mark is converted to the 5-point scale:** `score ÷ max_score × 5`.
2. **Subject average** = weighted average of that subject's marks. Weights depend on the type of assessment and are stored in `school_settings.ranking_weights`:

   | Type | Default weight |
   |---|---|
   | Daily, homework, classwork | 1 |
   | Quiz | 1.5 |
   | Monthly | 2 |
   | Midterm | 3 |
   | Final | 4 |

3. **Overall average** = plain average of the subject averages (every subject counts the same, however many marks it has).
4. **Position** = rank of the overall average inside the class (equal averages share a position).

Only published assessments count.

## Privacy

- Students and parents receive **only their own** position and the class size — never a list of classmates.
- The full class list is visible only to teachers of that class and to the director/administrator.
- `school_settings.ranking_visibility`:
  - `anonymous` (default) — students see their own position only.
  - `hidden` — students and parents do not see a position at all.
  - `full` — reserved; the platform currently still shows students only their own position.

To change weights, the director/administrator updates `school_settings.ranking_weights` (Supabase → Table editor). The change is recorded in the audit log.
