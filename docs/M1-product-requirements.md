# Sampurn Chaturmas – Product Requirements (M1)

## 1. Product identity

- **App name:** संपूर्ण चातुर्मास (Sampurn Chaturmas)
- **Primary language:** Marathi
- **Platforms:** Android + iOS
- **Product vision:** Bring the traditional Sampurn Chaturmas book into a beautiful, accessible digital devotional experience.
- The physical book supplied by the user is the primary content reference.

## 2. Core experience

### Modern text reader (decision M2.20)

Product decision (M2.20): the app is a **modern Unicode Marathi text reader only**. The earlier hybrid design
(original scanned pages, a mode switch, page zoom) was removed and is not planned.

- Modern Unicode Marathi text on fixed pages with stable page ids.
- Previous / next controls, a page scrubber and a Kindle-style page curl.
- Adjustable font size and spacing.
- Reading progress synchronization where page mapping is verified.
- Bookmarks and reading history.
- Offline reading.

### Devotional modules

Proposed modules, subject to verification against the book's index:

- ग्रंथ वाचन
- व्रते व उपासना
- स्तोत्रे व आरत्या
- सण व उत्सव
- पूजा विधी
- धार्मिक कहाण्या
- दिनविशेष
- माझे आवडते

## 3. Design requirements

- Premium, modern UI/UX.
- Royal blue and antique gold identity inspired by the original cover.
- Warm ivory reading surfaces.
- Traditional Vitthal-Rukmini devotional artwork.
- Excellent Marathi typography.
- Smooth animations and transitions.
- Light and dark themes.
- Accessible text sizing.
- Simple navigation suitable for all age groups.

## 4. Monetization

Free with advertisements + paid ad-free unlock.

**Free:**

- Core reading experience.
- Basic devotional features.
- Appropriate advertisements.

**Paid:**

- One-time purchase.
- Removes advertisements throughout the app.
- Retains all free features.
- Restore purchase support.
- Ad-free entitlement persists across supported devices.

No advertisements during book reading, prayers, or audio playback.

## 5. Technical direction

- React Native + Expo.
- TypeScript.
- Shared Android and iOS codebase.
- Offline-first architecture.
- Local database for reading progress and bookmarks.
- Google AdMob.
- Google Play Billing.
- Apple StoreKit.
- Secure purchase verification and entitlement restoration.

## 6. Quality requirements

- Correct Marathi Unicode rendering.
- Fast loading and smooth scrolling.
- Reliable offline access.
- No loss of reading progress.
- Accessible UI.
- Privacy-conscious analytics and advertisements.
- Automated tests for core reading and purchase flows.

## 7. Content and copyright

- The physical book is the primary reference.
- No invented chapters or altered religious teachings.
- Digitization and commercial distribution require appropriate rights.
- The modern transcription must be checked for accuracy against the physical book.
- Actual book index and content structure remain pending.

## 8. Milestones

| Milestone | Scope | Status |
|---|---|---|
| M1 | Product requirements | Initial direction established (this document) |
| M2 | Visual design system | Not started |
| M3 | Screen architecture and UX | Not started |
| M4 | Book digitization and content model | Blocked on book index and rights |
| M5 | Technical architecture | Not started |
| M6 | Development | Not started |
| M7 | Testing and optimization | Not started |
| M8 | Store launch | Not started |

## 9. Pending decisions

- Exact book index and chapter structure.
- Digital reproduction and distribution rights.
- Audio content scope.
- Final advertising placements and frequency.
- Ad-free purchase price.
- Whether additional devotional content will be included beyond the book.

## 10. M1 status

Initial product direction established. Pending content and commercial decisions remain open.
