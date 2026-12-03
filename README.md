# Near Me Friends (We Friends)

> *"Discover People. Build Connections. Find Your Community."*

**Near Me Friends** is a privacy-first, location-based social networking Progressive Web Application (PWA) for verified adults (18+), built as a modular monolith with **Next.js + TypeScript** on the frontend, **Java 25 + Spring Boot 4.0.10** on the backend, and **PostgreSQL 17 + PostGIS** for privacy-safe geospatial discovery.

## Repository Structure

```text
WeFriends/
├── frontend/            # Next.js PWA (TypeScript, Tailwind CSS, shadcn/ui, MapLibre GL JS)
├── backend/             # Java 25 + Spring Boot 4.0.10 modular monolith (Maven, Flyway)
├── infrastructure/      # Docker helpers and local environment scripts
├── docs/                # PRD, System Architecture, Database Schema, Roadmap
├── docker-compose.yml   # Local PostgreSQL 17 + PostGIS & MinIO (S3-compatible storage)
└── .env.example         # Local development environment template
```

## Documentation

- [Product Requirements](docs/PRODUCT_REQUIREMENTS.md)
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Security Controls](docs/SECURITY.md)
- [Deployment Runbook](docs/DEPLOYMENT.md)
- [India Launch Compliance Checklist](docs/COMPLIANCE_INDIA_LAUNCH.md)

## Local Development Setup (Phase 0)

### Prerequisites
- **Java 25** (JDK 25)
- **Maven** (or `./mvnw` wrapper in `backend/`)
- **Node.js 20+** & **npm 10+**
- **Docker Desktop** (for PostgreSQL 17 + PostGIS and MinIO)

### 1. Configure Environment
Copy `.env.example` to `.env` and adjust local credentials if needed.

### 2. Start Local Infrastructure
```bash
docker compose up -d
```

### 3. Run Backend
```bash
cd backend
./mvnw spring-boot:run
```

### 4. Run Frontend
```bash
cd frontend
npm install
npm run dev
```

