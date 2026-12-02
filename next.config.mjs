/** Ekspor statis: hasil `npm run build` ada di folder out/ dan bisa diunggah ke
    hosting statis mana pun (Netlify Drop, Vercel, GitHub Pages). */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true
};
export default nextConfig;
