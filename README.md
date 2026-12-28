# open-container-load-calculator

Open-source 3D container load calculator and multi-SKU cargo packing optimizer for exporters, freight forwarders, and warehouse planners.

## Features

- **Container & Truck Fleet Library**: Standard ISO equipment (`20GP`, `40GP`, `40HC`, `45HC`, `20RF`, `40RF`) and box trucks (`24ft`, `53ft`) with exact internal dimensions, tare weights, and payload limits.
- **Multi-SKU Physical Constraints**: Supports `STACKABLE` vs `NON_STACKABLE`, `KEEP_UPRIGHT` rotation lock, `MAX_STACK_WEIGHT`, packaging types (`CARTON`, `PALLET`, `CRATE`), and unloading sequence priority.
- **Deterministic 3D Packing Engine**: Extreme-point 3D bin-packing optimizer computing exact `(x, y, z)` coordinates, multi-container spillover, Center-of-Gravity balance, and `decimal.js` CBM/cost metrics.
- **Interactive Three.js 3D Viewer**: Orbit, zoom, toggle X-Ray / Wireframe / Cutaway modes, click or hover cargo items to inspect coordinates, and scrub the **Step-by-Step Loading Sequence Slider** (`Step 1` to `Step N`).
- **Fleet Cost Comparison & RBAC**: Compare equipment combinations by cost efficiency and volume utilization. `LOAD_PLANNER` and public `/plan/:shareCode` routes hide freight rates; `ADMIN` and `FINANCE` roles see cost breakdowns and immutable audit logs.
- **Documents & Exports**: One-click `pdf-lib` **Container Stuffing Plan & Loading Diagram** PDF and formula-safe CSV packing list export.

## Quick Start

```bash
npm install
npm run dev
```

Run deterministic 3D packing and export unit tests:

```bash
npx --yes tsx --test src/engine/packer.test.ts src/utils/exports.test.ts
```

## Production Docker Deployment

```bash
docker compose -f docker-compose.prod.yml up --build -d
```

## License

Licensed under the [Apache-2.0 License](./LICENSE).
