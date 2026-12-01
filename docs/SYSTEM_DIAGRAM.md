# System diagram — Restaurant SaaS

Editable FigJam architecture is generated separately. This file is the same model in Mermaid for the repo.

## Runtime architecture

```mermaid
flowchart LR
  subgraph client ["Clients"]
    guestPhone["Guest Phone QR"]
    adminWeb["Restaurant Admin"]
    platformWeb["Super Admin"]
  end
  subgraph gateway ["Edge Gateway"]
    nextBff["Next.js Web BFF"]
  end
  subgraph service ["Application"]
    nestApi["NestJS API"]
    importWorker["Menu Import Worker"]
  end
  subgraph datastore ["Data"]
    postgres["PostgreSQL Prisma"]
    mediaStore["Media Local or R2"]
  end
  subgraph external ["External"]
    openaiVision["OpenAI Vision"]
  end

  guestPhone -->|"HTTPS menu orders"| nextBff
  adminWeb -->|"HTTPS admin"| nextBff
  platformWeb -->|"HTTPS platform"| nextBff
  guestPhone <-->|"Socket.IO orders"| nextBff
  adminWeb <-->|"Socket.IO board"| nextBff
  nextBff -->|"Proxy /backend"| nestApi
  nestApi -->|"Read Write tenant data"| postgres
  nestApi -->|"Store media objects"| mediaStore
  nestApi -->|"Enqueue extract jobs"| importWorker
  importWorker -->|"Persist drafts"| postgres
  importWorker -.->|"OpenAI: OCR menu photos"| openaiVision
```

## Guest order journey

```mermaid
flowchart TD
  scanQr["Scan table QR /ar/q/TOKEN"] --> validate["API validates QR token"]
  validate --> session["httpOnly order_session binds tableId"]
  session --> hub["Category cards hub"]
  hub --> hashMenu["Full menu #category-id"]
  hashMenu --> cart["Local cart"]
  cart --> place["POST /public/orders"]
  place --> track["Tracking page"]
  track --> pendingCancel["Cancel if PENDING"]
  track --> staffFlow["Staff accept prepare ready"]
  place --> board["Admin orders board + realtime"]
```

## How a new guest on the same table is detected

- The printed QR is **stable per table** (token → tableId).
- Each scan creates a **new browser `order_session`** (new `sid`), not a shared “table occupancy” lock.
- Leaving the café does **not** notify the server; the previous session just expires (`ORDER_SESSION_TTL_SECONDS`) or is unused.
- A new order is “new” because it gets a new `orders` row + `publicCode` + `trackingToken`, still tagged with the same `tableId` / `tableCode` for the manager.
