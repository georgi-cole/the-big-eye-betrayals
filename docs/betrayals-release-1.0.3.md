# The Big Eye: Betrayals 1.0.3

## What’s new

Live Chat follows up more reliably on vote pacts and published Round Table results. Guests can clarify who won Night Shields at Safety, and secret votes and private handoffs stay with the people who know them.

## Store preparation

- **App Store Connect.** The production branch uploads a signed, review-eligible build for `com.georgicole.thebigeye.betrayals`. Select the exact 1.0.3 build after Apple processes it and review the export-compliance questions.
- **Google Play Console.** The production branch produces a signed AAB for `com.georgicole.thebigeye.betrayals`. The Actions artifact name includes its version code. Use that bundle for the 1.0.3 production draft.
- **Live Chat privacy.** Before submission, update the public privacy policy and verify App Privacy and Data safety declarations. Generated dialogue sends player-written messages, recent conversation text, and game context through the Betrayals Supabase function to its configured AI provider. Confirm the production provider configuration, retention and deletion practices, and the player-facing disclosure and permission flow before submission. [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/#privacy), [App Privacy details](https://developer.apple.com/app-store/app-privacy-details/), [Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
