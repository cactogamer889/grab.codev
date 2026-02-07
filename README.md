# Grab.Codev

Advanced GitHub code search tool with powerful filtering capabilities.

## Features

- 🔍 Search millions of public GitHub repositories
- 📝 Code search with regex support
- 🏷️ Advanced filtering (language, stars, file type, etc.)
- ⭐ Popular repositories filter
- ✅ Official/organization verification
- ⚡ Recently active repositories
- 🎨 Modern, responsive UI

## Tech Stack

- **Frontend:** React + Vite + Tailwind CSS
- **Backend:** Node.js + Express + GitHub API
- **Icons:** Lucide React

## Environment Variables

Create a `.env` file in the root directory:

```env
GITHUB_TOKEN=your_github_personal_access_token
```

## Development

```bash
npm install
npm run dev
```

## Build for Production

```bash
npm run build
```

## Deploy to Vercel

1. Push your code to GitHub
2. Connect your repository to Vercel
3. Set the `GITHUB_TOKEN` environment variable in Vercel dashboard
4. Deploy!

## License

ISC