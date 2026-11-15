# Student logins — how they work

## In the website (administrator)
Portal → **Administration → Student logins**

1. **Create accounts for a class** — choose the class (for example 8-B) and how many (1–60).
   Logins look like `8b-01`, `8b-02`, … and each gets its own password. Print the sheet if you like.
2. **Give me a free login** — picks one unused account of that class at random, marks it as
   "Given out" and shows the login and password (copy or print).
3. The student signs in with it. Before anything else, the website asks for:
   first name, surname, gender, class, date of birth and (optionally) their phone.
   After saving, the account shows the student's real name and "Profile filled".
4. To see a password again, open the class and press **Show** next to the login,
   or **Print logins** for the whole class.

## In Supabase (SQL Editor → paste one line → Run)
```sql
select * from create_student_logins('8-B', 25);              -- create 25 accounts for 8-B
select * from take_free_login('8-B');                        -- hand out one free login of 8-B
select login, password, full_name, class_name from find_logins('8-B');   -- all of 8-B
select * from find_logins(p_search => 'Karimov');            -- by name, login or student code
```

## Security
- Passwords issued by the school are stored **encrypted** (pgcrypto). The key is kept in
  **Supabase Vault**, in a schema the website's API cannot reach.
- Only an active **administrator** (or the database owner in the SQL editor) can read them.
  Teachers, the director, parents and students cannot — this is covered by automated tests.
- Every lookup, hand-out and batch creation is written to the **audit log**.
- If a student changes their own password, the stored copy is marked
  "changed by the student"; use **New password** on the Users page to issue a new one.
- Accounts created with a login on the **Users** page, and every **New password**, are stored the same way.
