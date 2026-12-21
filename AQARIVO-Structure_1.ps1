# Run in PowerShell from the project folder.

# Shared project structure
$files = @(
    "README.md", ".gitignore", "docker-compose.yml",
    "backend/package.json", "backend/tsconfig.json", "backend/.env.example",
    "backend/src/app.ts", "backend/src/server.ts",
    "backend/src/config/database.ts", "backend/src/config/env.ts",
    "backend/src/middlewares/errorHandler.ts",
    "backend/src/middlewares/auth.ts",
    "backend/src/middlewares/authorize.ts",
    "backend/src/middlewares/validate.ts",
    "backend/src/routes/index.ts",
    "backend/src/utils/apiResponse.ts",
    "backend/src/types/express.d.ts",
    "backend/uploads/.gitkeep",
    "frontend/package.json", "frontend/index.html", "frontend/vite.config.ts",
    "frontend/tsconfig.json", "frontend/tsconfig.app.json", "frontend/tsconfig.node.json",
    "frontend/eslint.config.js", "frontend/.env.example",
    "frontend/src/App.tsx", "frontend/src/App.css",
    "frontend/src/index.css", "frontend/src/main.tsx",
    "frontend/src/assets/.gitkeep",
    "frontend/src/components/layout/Navbar.tsx",
    "frontend/src/components/layout/Footer.tsx",
    "frontend/src/components/layout/DashboardLayout.tsx",
    "frontend/src/components/common/Button.tsx",
    "frontend/src/components/common/Loading.tsx",
    "frontend/src/components/common/EmptyState.tsx",
    "frontend/src/routes/AppRoutes.tsx",
    "frontend/src/routes/ProtectedRoute.tsx",
    "frontend/src/services/api.tsx",
    "frontend/src/hooks/.gitkeep",
    "frontend/src/types/.gitkeep",
    "frontend/src/utils/.gitkeep",
    "database/migrations/001_initial_schema.sql",
    "database/seeds/001_reference_data.sql",
    "docs/ERD.md", "docs/API.md", "docs/postman/.gitkeep"
)

# Developer 1 - Hamza: Real Estate & Discovery
$hamza = @("properties", "propertyTypes", "locations", "propertyImages",
           "search", "virtualTours", "priceHistory")

# Developer 2 - Hanfi: Users & Communication
$hanfi = @("auth", "users", "favorites", "savedSearches",
           "appointments", "conversations", "messages", "notifications")

# Developer 3 - Tarek: Business & Administration
$tarek = @("admin", "reports", "subscriptionPlans", "subscriptions",
           "payments", "featuredProperties", "analytics")

# Backend files for each API feature
foreach ($name in ($hamza + $hanfi + $tarek)) {
    $files += @(
        "backend/src/routes/$name-routes.ts",
        "backend/src/controllers/$name-controller.ts",
        "backend/src/services/$name-service.ts",
        "backend/src/validators/$name-validator.ts",
        "backend/tests/$name-test.ts"
    )
}
$files += @(
    "backend/src/services/aiSearch-service.ts",
    "backend/src/services/stripe-service.ts",
    "backend/src/sockets/chat.socket.ts",
    "backend/src/middlewares/upload.ts"
)

# Hamza - Frontend
$files += @(
    "frontend/src/pages/Home.tsx",
    "frontend/src/pages/ExploreProperties.tsx",
    "frontend/src/pages/PropertyDetails.tsx",
    "frontend/src/pages/CreateProperty.tsx",
    "frontend/src/pages/EditProperty.tsx",
    "frontend/src/pages/OwnerProperties.tsx",
    "frontend/src/components/property/PropertyCard.tsx",
    "frontend/src/components/property/PropertyForm.tsx",
    "frontend/src/components/property/PropertyGallery.tsx",
    "frontend/src/components/property/PropertyMap.tsx",
    "frontend/src/components/property/VirtualTour.tsx",
    "frontend/src/components/property/PriceHistory.tsx",
    "frontend/src/components/search/SearchBar.tsx",
    "frontend/src/components/search/Filters.tsx",
    "frontend/src/components/search/Sort.tsx",
    "frontend/src/components/search/Pagination.tsx",
    "frontend/src/components/search/AISearch.tsx",
    "frontend/src/services/property-service.tsx",
    "frontend/src/services/search-service.tsx"
)

# Hanfi - Frontend
$files += @(
    "frontend/src/pages/Login.tsx",
    "frontend/src/pages/Register.tsx",
    "frontend/src/pages/ForgotPassword.tsx",
    "frontend/src/pages/ResetPassword.tsx",
    "frontend/src/pages/Profile.tsx",
    "frontend/src/pages/CustomerDashboard.tsx",
    "frontend/src/pages/Favorites.tsx",
    "frontend/src/pages/CompareProperties.tsx",
    "frontend/src/pages/SavedSearches.tsx",
    "frontend/src/pages/Appointments.tsx",
    "frontend/src/pages/Messages.tsx",
    "frontend/src/pages/Notifications.tsx",
    "frontend/src/components/account/FavoriteButton.tsx",
    "frontend/src/components/account/LanguageSwitcher.tsx",
    "frontend/src/components/chat/ChatBox.tsx",
    "frontend/src/context/AuthContext.tsx",
    "frontend/src/i18n/index.tsx",
    "frontend/src/i18n/locales/ar.json",
    "frontend/src/i18n/locales/en.json"
)
foreach ($name in $hanfi) {
    $files += "frontend/src/services/$name-service.tsx"
}

# Tarek - Frontend
$files += @(
    "frontend/src/pages/admin/AdminDashboard.tsx",
    "frontend/src/pages/admin/ManageUsers.tsx",
    "frontend/src/pages/admin/ManageProperties.tsx",
    "frontend/src/pages/admin/Reports.tsx",
    "frontend/src/pages/admin/PlatformAnalytics.tsx",
    "frontend/src/pages/OwnerDashboard.tsx",
    "frontend/src/pages/OwnerAnalytics.tsx",
    "frontend/src/pages/Subscriptions.tsx",
    "frontend/src/pages/PaymentHistory.tsx",
    "frontend/src/pages/FeaturedProperties.tsx",
    "frontend/src/pages/MortgageCalculator.tsx",
    "frontend/src/pages/InvestmentCalculator.tsx",
    "frontend/src/components/business/SubscriptionCard.tsx",
    "frontend/src/components/business/AnalyticsChart.tsx",
    "frontend/src/components/business/ReportButton.tsx",
    "frontend/src/utils/mortgageCalculator.tsx",
    "frontend/src/utils/investmentCalculator.tsx",
    "frontend/src/services/stripe-service.tsx",
    "frontend/public/manifest.webmanifest",
    "frontend/public/service-worker.js",
    "frontend/public/offline.html",
    "frontend/public/icons/.gitkeep",
    "frontend/tests/.gitkeep"
)
foreach ($name in $tarek) {
    $files += "frontend/src/services/$name-service.tsx"
}

# Create missing directories and zero-byte files without overwriting anything
foreach ($file in $files) {
    $parent = Split-Path -Parent $file
    if ($parent) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    if (-not (Test-Path -LiteralPath $file)) {
        New-Item -ItemType File -Path $file | Out-Null
    }
}

# Display the complete project structure
tree /F /A
