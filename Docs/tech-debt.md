# Known gaps

Deliberate shortcuts and unproven paths, each with what should trigger the fix.

| Gap | Why it's open | Do it when |
|---|---|---|
| Log events carry no request or correlation id | The three events (SPEC-001 §9) are emitted from library code with no request in hand; adding one means threading it through every operation | The first time a production log line can't be tied to a request, or when SPEC-002 adds more events |
| Magic-link sign-in has never run end to end | Email sign-in is off until custom SMTP exists (BR-FOUND-2); only "off" and the settings check are tested | Custom SMTP is configured in Supabase |
| Real Google sign-in is checked only by hand | Automated Google sign-in needs a real account, which tests may not use | Every release (AC-23); see the README's release check |
| Simultaneous joins by the same person aren't tested | The database's insert-or-ignore makes the second a no-op, but no test runs two at once | A duplicate membership or `member.joined` entry is ever seen |
