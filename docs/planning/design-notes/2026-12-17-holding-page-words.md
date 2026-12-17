> Changed by D84 (17 Dec 2026), which wins over the text below: the signed-out holding page says "Sign in to continue", with the email address already filled in; on another device the line is "Use the email address we sent the link to, and the password you chose when you signed up.", also with the address filled in; after too many presses "That's too many tries for now. Try again in an hour." A browser with no session cannot know that a link is dead, so that state is shown on the holding page after signing in.

# D79 holding page copy: draft 1 (default page and deliverable 1)

Draft only. Nothing in the repository was changed. Not checked with a screen reader: the last
column is the intended behaviour, for test-engineer and axe to confirm.

## The page in its default state

```
[logo]

Check your email

We sent a link to priya@example.com. Use it to verify your email
address and get into your workspace.

The link works for 24 hours.

Can't find it? Check the address above, then your spam or junk
folder. It can take a minute to arrive.

[ Send the email again ]      (greyed out for the first minute)
You can send it again in a minute.

[ Change email address ]

Still can't verify your email address? Email us at support@example.com.

Sign out
```

## Deliverable 1: every piece of text

Keys start with `common.auth.verify.` unless they begin with `common.` in full.
`{email}` is the address the email went to, shown in full, in bold, never shortened.

| # | State | Element | Words | Key | Screen reader |
|---|---|---|---|---|---|
| 1 | Waiting | Browser tab title | Check your email | `title` | Plain, read on arrival |
| 2 | Waiting | Heading (h1) | Check your email | `title` | Plain; focus lands here on arrival |
| 3 | Waiting | Body | We sent a link to {email}. Use it to verify your email address and get into your workspace. | `body` | Plain |
| 4 | Waiting | Body | The link works for 24 hours. | `linkLifetime` | Plain |
| 5 | Waiting | Body | Can't find it? Check the address above, then your spam or junk folder. It can take a minute to arrive. | `notArrived` | Plain |
| 6 | Waiting | Button | Send the email again | `resend.action` | Plain |
| 7 | Waiting, first minute after any email | Line under the button | You can send it again in a minute. | `resend.wait` | Plain, read with the button; nothing announced when it goes |
| 8 | Waiting | Button | Change email address | `change.action` | Plain |
| 9 | Waiting / Support | Body with link (the address is the link) | Still can't verify your email address? Email us at {supportEmail}. | `support.body` | Plain |
| 10 | Support | Subject of the email that opens | I can't verify my email address | `support.subject` | Not read |
| 11 | Waiting | Link | Sign out | `signOut.action` | Plain |
| 12 | Email sent again | Button while sending | Sending… | `resend.busy` | Polite |
| 13 | Email sent again | Status message (success) | We sent a new email, and links in earlier emails no longer work. | `resend.sent` | Polite |
| 14 | Email limit reached | Status message (error); the send button is removed while it shows | We can't send another email to this address for now. Try again in 24 hours, or change the email address. | `resend.limit` | Assertive |
| 15 | Changing the address | Heading (h2) | Change email address | `change.title` | Plain; focus moves to the field |
| 16 | Changing the address | Body | We'll send a new link to this address. Links in earlier emails will stop working. | `change.body` | Plain |
| 17 | Changing the address | Field label (field starts filled with the current address) | Email address | `change.email.label` | Plain |
| 18 | Changing the address | Field message (suggestion) | Did you mean {domain}? | The sign-up key, not a new one | Polite |
| 19 | Changing the address | Field message: not a valid address | Enter a valid email address | The sign-up key, not a new one (PRD TEN-01 wording) | Plain, read with the field when focus returns to it |
| 20 | Changing the address | Field message: same as the current one | This is the address we already have. Change it, or cancel and send the email again. | `change.email.same` | Plain, read with the field |
| 21 | Changing the address | Button (primary) | Save and send email | `change.save` | Plain |
| 22 | Changing the address | Button while saving | Saving… | `change.saving` | Polite |
| 23 | Changing the address | Button | Cancel | `change.cancel` | Plain; focus returns to "Change email address" |
| 24 | Changing the address: could not save | Status message (error) beside the buttons | We couldn't change the email address, so it is still {email}. Check your connection and try again. | `change.failed` | Assertive |
| 25 | Address changed | Status message (success); rows 3 and 7 now show the new address and the wait | We changed your email address and sent a link to {email}. | `change.done` | Polite |
| 26 | Change limit reached | Body in place of the "Change email address" button | You've changed the email address {max} times, which is the most we allow. If it is still wrong, email us at {supportEmail}. | `change.limit` | Plain. Assertive only if a change the page still offered is refused |
| 27 | Link expired or replaced, signed in (shown on the holding page) | Status message (error) | That link no longer works. Use the link in the newest email, or send the email again. | `link.notWorking` | Assertive |
| 28 | Link expired or replaced, signed out (the link's own page) | Heading (h1) | This link no longer works | `link.notWorkingTitle` | Plain |
| 29 | Link expired or replaced, signed out | Body | It has expired, or a newer email replaced it. Sign in to send a new one. | `link.notWorkingBody` | Plain |
| 30 | Link expired or replaced, signed out | Button (primary) | Sign in | `common.auth.signIn.action` | Plain |
| 31 | Signed out because the address was verified elsewhere | Heading (h1) | Email address verified | `verified.title` | Polite, once, with row 32 |
| 32 | Signed out because the address was verified elsewhere | Body | The link was opened in another browser or on another device. Sign in here to open your workspace. | `verified.elsewhereBody` | Polite, once |
| 33 | Signed out because the address was verified elsewhere | Button (primary) | Sign in | `common.auth.signIn.action` | Plain; takes focus if the focused button has gone |
| 34 | Other device, after the link | Heading (h1) | Email address verified | `verified.title` | Plain |
| 35 | Other device, after the link | Body above the sign-in form | Sign in to finish. Use the email address and password you chose when you signed up. | `verified.signInBody` | Plain |
| 36 | Request failed: sending again | Status message (error) with "Try again" | We couldn't send the email. Check your connection and try again. | `resend.failed` | Assertive |
| 37 | Request failed: signing out | Status message (error) | We couldn't sign you out. Check your connection and try again. | `signOut.failed` | Assertive |
| 38 | Request failed: the page did not load | Status message (error) with "Try again" | We couldn't load this page. Check your connection and try again. | `loadFailed` | Assertive |
| 39 | Request failed | Button inside the status message | Try again | `common.tryAgain` | Plain |
| 40 | Signing out | Link while signing out | Signing out… | `signOut.busy` | Polite |

# D79 holding page copy: draft 2 (deliverables 2 to 6 and open questions)

Draft only. Nothing in the repository was changed.

## 2. Order, primary button, the wait

Top to bottom: logo; heading; the sentence with the address; "The link works for 24 hours.";
the "Can't find it?" line; the status message when there is one; "Send the email again" with its
wait line; "Change email address"; the support line; "Sign out".

Reasoning: the page reads as a ladder, from what most people need (go to the mailbox) down to
what almost nobody needs (support, sign out), and each rung of "Can't find it?" (address, spam,
wait) sits directly above the button that fixes it.

Primary: "Send the email again" is the main button and comes first, drawn as the secondary
variant, not the filled one. The real main action is in the mailbox, and a filled button invites a
press that ends the link already on its way. The filled button appears only where one press is
the obvious next step: "Save and send email" in the form, "Sign in" in the two signed-out states.
Alternative: fill "Send the email again".

Wait: available after one minute, not at once. The PRD allows the email a minute to arrive; a
press before then uses one of three emails and ends the link about to arrive. Meanwhile the
button is greyed out and the line under it says "You can send it again in a minute." No ticking
countdown (`a11y-live`, `motion-never`). The same minute follows each send and each change.

## 3. Button wording

- "Send the email again". Alternative: "Send verification email again" (Mohsin's words). Mine is
  shorter, the page is about one email so "verification" adds nothing, and "resend" is avoided as
  less plain.
- "Change email address" (Mohsin's words, kept). Alternative: "Use a different email address".
  Kept because it is verb and noun, matches the form's heading, and is the phrase D76 will need
  in account settings, so one action has one name.
- In the form: "Save and send email". Alternative: "Send to this address".

## 4. Spam line

Include it, as the middle of one line: "Can't find it? Check the address above, then your spam or
junk folder. It can take a minute to arrive." It is the commonest cause, costs the person
nothing, and saves one of three emails. It sits above the buttons so it is read before they are
pressed.

## 5. Other-device page

Heading (kept): "Email address verified"
Line beneath: "Sign in to finish. Use the email address and password you chose when you signed up."

One sentence on the heading: to someone who never signed up and opens the link from curiosity,
"Email address verified" reads as "you have just approved an account", with nothing to say it
was not them; my alternative is the heading "Sign in to finish" with "Your email address is
verified." as the first line beneath.

## 6. Conflicts and gaps

1. DESIGN.md contradicts itself on length: `comp-alert-bar` says one sentence, `voice-errors`
   says one or two. Assumed: errors may use two, successes one.
2. `state-error-action` asks for "Try again" on every failed action; at the email limit trying
   again cannot work, so row 14 has no action.
3. `color-meaning` keeps amber for two meanings only, so both limits are error-family or plain
   text, never a warning bar.
4. The one-minute wait needs a disabled button; `gap-hover-pressed` says disabled colours are not
   designed (shadcn defaults apply).
5. Glossary: no entry for verify, email address, sign in, sign out, workspace. Decisions log says
   "confirmation email" (D65, D70, D72) and "verification email" (D79, PRD). I used "verify"
   throughout. "Link" in the glossary is the verb for chat to customer; here it is the noun, as
   the PRD uses it.
6. ARCH-04d draft: C6 says "Resend email" and "Resend and Sign out are the only actions"; B3 says
   one action per message card; its Definitions table gives a verify link the reset sentence
   "This link has expired. Request a new one.", which is untrue for a replaced link. D79 is newer
   on all three.
7. PRD TEN-01: "Enter a valid email address" used letter for letter.

## Open questions

1. Mohsin: one-minute wait or at once. Recommend one minute.
2. Mohsin: the support address, and written out or a "Contact support" link. Recommend written out.
3. Architect: does the page know the first email was sent when the address was already at its limit.
4. Architect and security: what the click has done on another device before sign-in.
5. Architect: a new address that is itself at its limit when changing.
