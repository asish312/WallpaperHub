# WallpaperHub Architecture v1.1

> **Single Source of Truth (SSOT)**

## 1. Vision

WallpaperHub automatically rotates iPhone wallpapers.

### Responsibilities

  Layer               Responsibility
  ------------------- -------------------
  Google Drive        Wallpaper storage
  Google Sheets       Configuration
  Apps Script         Business logic
  Script Properties   Runtime state
  iOS Shortcut        Thin client

------------------------------------------------------------------------

# 2. High Level Architecture

``` text
                 Google Drive
          (Wallpaper Library)
                   │
                   ▼
           DriveRepository
                   ▲
                   │
      CategoryResolver Service
         ▲                 ▲
         │                 │
SettingsRepository    API categoryId
         │
         ▼
 Google Sheet Configuration
         │
         ▼
     RotationService
         │
         ▼
     StateRepository
         │
         ▼
      REST API (/exec)
         │
         ▼
      iOS Shortcut
         │
         ▼
      Set Wallpaper
```

------------------------------------------------------------------------

# 3. Project Structure

``` text
00_Bootstrap.gs
01_Configuration.gs
02_Api.gs

10_Model_Category.gs
11_Model_WallpaperAsset.gs
12_Model_RotationState.gs

20_Repository_Drive.gs
21_Repository_State.gs
22_Repository_Settings.gs

30_Service_Category.gs
31_Service_Rotation.gs
32_Service_Schedule.gs
33_Service_CategoryResolver.gs

40_ResponseBuilder.gs
50_Utility_Logger.gs
51_Utility_Validator.gs
52_Utility_DateTime.gs
```

------------------------------------------------------------------------

# 4. Google Drive

``` text
Wallpaper Library
├── Categories
│   ├── Family Memories
│   ├── Nature Photography
│   ├── Spiritual
│   ├── Inspirational Quotes
│   ├── Travel
│   └── Seasonal
├── Inbox
└── Archive
```

Category folders are scanned recursively. Images may be stored directly inside a category or at any nesting depth below it. Nested folder names require no Google Sheet or application configuration.

------------------------------------------------------------------------

# 5. Google Sheet

Spreadsheet: **WallpaperHub Configuration**

## Profiles

  --------------------------------------------------------------------------------------------------------------------------------------------------------
  Profile        Enabled   Default Category     Mon       Tue                  Wed      Thu       Fri                    Sat      Sun         Rotation
                                                                                                                                              Mode
  -------------- --------- -------------------- --------- -------------------- -------- --------- ---------------------- -------- ----------- ------------
  my_iphone   TRUE      nature_photography   DEFAULT   nature_photography   travel   DEFAULT   inspirational_quotes   travel   spiritual   SEQUENTIAL

  --------------------------------------------------------------------------------------------------------------------------------------------------------

`DEFAULT` = use **Default Category**.

## Categories

  Category ID            Display Name           Enabled   Priority
  ---------------------- ---------------------- --------- ----------
  nature_photography     Nature Photography     TRUE      100
  family_memories        Family Memories        TRUE      100
  travel                 Travel                 TRUE      100
  spiritual              Spiritual              TRUE      100
  inspirational_quotes   Inspirational Quotes   TRUE      100

------------------------------------------------------------------------

# 6. Runtime State

Property Key

``` text
ROTATION_STATE_<profileId>
```

Stores only:

``` json
{
  "mode":"MANUAL",
  "lastPlayed":{
    "nature_photography":"FILE_ID",
    "travel":"FILE_ID"
  }
}
```

------------------------------------------------------------------------

# 7. Category Resolution

Priority:

1.  API `categoryId` (temporary override)
2.  Weekday category
3.  Default category
4.  First enabled category containing wallpapers
5.  Error

Manual override never changes configuration.

------------------------------------------------------------------------

# 8. Rotation Algorithm

``` text
Receive Category
      │
Load wallpapers
      │
Sort
      │
Read lastPlayed
      │
Next wallpaper
      │
Update lastPlayed
      │
Return downloadUrl
```

------------------------------------------------------------------------

# 9. API

## Next Wallpaper

``` http
GET /exec?action=next&profileId=my_iphone
```

## Temporary Override

``` http
GET /exec?action=next&profileId=my_iphone&categoryId=travel
```

## Status

``` http
GET /exec?action=status&profileId=my_iphone
```

## Categories

``` http
GET /exec?action=categories
```

## Sample Response

``` json
{
  "success":true,
  "application":"WallpaperHub",
  "version":"1.1.0",
  "data":{
    "fileName":"IMG_3358.JPG",
    "downloadUrl":"https://drive.google.com/uc?export=download&id=..."
  }
}
```

------------------------------------------------------------------------

# 10. iOS Shortcut

```
The Shortcut should stay intentionally small.

Request next wallpaper
        ↓
Validate response
        ↓
Download image
        ↓
Save to Photos (optional)
        ↓
Set Wallpaper
        ↓
Show notification (optional)

No business logic.

No rotation logic.

No state.

No category decisions.

Everything belongs to the backend.
```

Automation: - Daily - 6:00 AM - Run Immediately

------------------------------------------------------------------------

# 11. Backend Tests

## Repository

-   SettingsRepository
-   DriveRepository
-   StateRepository

## Services

-   CategoryResolver
-   RotationService

## End-to-End

1.  Load profile
2.  Resolve category
3.  Rotate wallpaper #1
4.  Rotate wallpaper #2
5.  Manual override
6.  Restore configuration
7.  Verify state

------------------------------------------------------------------------

# 12. Error Handling

-   Missing profile
-   Disabled profile
-   Missing category
-   Disabled category
-   Empty category
-   No enabled categories with wallpapers
-   Invalid API action

------------------------------------------------------------------------

# 13. Design Principles

-   Thin Shortcut
-   Business logic only in Apps Script
-   Google Drive stores content only
-   Google Sheet stores configuration only
-   Runtime state isolated by profile
-   Folder IDs and Spreadsheet IDs only
-   Repositories never contain business logic

------------------------------------------------------------------------

# 14. Future Roadmap

## AI / Apple Intelligence

-   Mood-based category selection
-   Calendar-aware wallpapers
-   Weather-aware policy
-   Focus Mode integration
-   Time-of-day rules
-   Location-aware wallpapers
-   Memory resurfacing ("On This Day")
-   Natural language commands
-   Weighted random selection
-   Favorites learning
-   Health endpoint
-   Analytics dashboard

------------------------------------------------------------------------

# 15. Version

Current Version: **1.1**

Status: **Production Ready**

------------------------------------------------------------------------
Future Apple Intelligence Features

Phase 1 (Core)
Sequential rotation.
Manual/automatic category selection.
Daily automation.

Phase 2 (Useful AI)
Semantic search: "Show calming wallpapers for today."
Mood categories: Calm, Focus, Energy, Gratitude.
Natural-language commands: "Switch to Nature Photography for this week."

Smart notifications: "Today's wallpaper is from your 2023 Japan trip."
I would not build initially
AI image generation.
AI tagging every photo.
Automatic image enhancement.
Complex recommendation engines.

Those add complexity without solving your current problem.


