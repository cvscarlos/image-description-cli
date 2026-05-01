# Unsplash Image Description Guide

_Practical metadata guidance informed by the Unsplash Research Dataset Lite._

This guide summarizes patterns visible in the Unsplash Research Dataset Lite: photographer descriptions, AI descriptions, keywords, colors, locations, and search-to-download conversions. Use it to shape prompts and review generated metadata.

---

## 1. Description Strategy

Useful Unsplash metadata usually works at two levels: a literal description of the image and searchable photographic context.

### Literal Scene

Describe the physical reality of the frame.

- **Formula:** `[Primary subject] + [action/pose] + [setting] + [lighting/time]`
- **Example:** _"Brown horse eating grass in a green field during golden hour."_
- **Useful terms when visible:** `daytime`, `outdoors`, `natural light`

### Photographic Context

Include photographic style terms when they are visible in the image.

- **Examples:** `shallow focus`, `selective focus`, `low angle`, `aerial view`, `macro photography`, `close-up`, `wide-angle`
- **Dataset pattern:** AI descriptions and keywords often include composition terms such as `selective focus`, `close up`, and `aerial`.

---

## 2. Utility Keywords

People do not only search for subjects; they also search by intended use. The conversions data includes usage-oriented searches such as:

| Intent Category  | Example Keywords                                                     |
| :--------------- | :------------------------------------------------------------------- |
| **Usage**        | `wallpaper`, `full hd wallpaper`, `background`, `desktop background` |
| **Theme**        | `minimalist`, `textures`, `abstract`, `aesthetic`                    |
| **Season/Event** | `winter`, `spring`, `golden hour`, `blue hour`                       |

Only add usage keywords when the composition supports that use. For example, use `wallpaper` or `background` when the image has enough negative space or broad visual appeal.

---

## 3. Keyword Taxonomy

Structure tags as a hierarchy instead of dumping near-duplicates:

1. **Category**
   - _Goal:_ Broad search coverage.
   - _Examples:_ `nature`, `animals`, `flowers`, `landscape`
2. **Subject**
   - _Goal:_ Accuracy.
   - _Examples:_ `pug`, `milky way`, `cherry blossom`, `iceland`
3. **Color/Mood**
   - _Goal:_ Visual preference.
   - _Examples:_ `grayscale`, `moody`, `vibrant`, `pastel`

The colors table exposes dominant color keywords. Add color tags when the color is visually important.

---

## 4. Location Metadata

Specific locations are common in the dataset and can be useful search context when they are known.

- Include city, region, and country when EXIF/GPS or user-provided context supports them.
- Name visible landmarks when known.
- If a precise location is not known, use only visible place types such as `tropical`, `alpine`, or `urban`.

---

## 5. Prompt Template

Use this prompt to turn proxy JPEGs into reviewable Unsplash metadata:

> Analyze this image for Unsplash metadata. Return:
>
> 1. **Title:** A literal, descriptive title, for example "Black dog running on beach during sunset".
> 2. **Description:** One natural sentence describing the subject, action or pose, setting, and lighting.
> 3. **Technical Style:** Identify visible style terms such as `shallow focus`, `aerial`, `macro`, or `close-up`.
> 4. **Tags:** 12 to 20 lowercase tags covering category, subject, mood, color, location, and valid utility use.
> 5. **Location:** Include location only when supported by EXIF/GPS or explicit user context.
> 6. **Utility:** Add `wallpaper` or `background` only if the composition supports that use.

---

_Informed by Unsplash Research Dataset Lite fields including `photos`, `keywords`, `conversions`, and `colors`._
