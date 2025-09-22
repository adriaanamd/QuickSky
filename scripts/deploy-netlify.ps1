param(
  [string]$siteName = "quicksky.netlify.app"
)

# Usage: .\scripts\deploy-netlify.ps1 -siteName "quicksky"
Write-Host "Building project..."
npm run build

Write-Host "Deploying to Netlify site: $siteName"
netlify deploy --dir=dist --prod --site $siteName

Write-Host "Done."
