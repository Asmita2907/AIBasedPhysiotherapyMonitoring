/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Primary Forest Green Palette
        primary: {
          50: '#F2F8F5',
          100: '#E1EFEA',
          200: '#C3DFD5',
          300: '#94C5B5',
          400: '#5BA48E',
          500: '#176B52', // Main Forest Green
          600: '#176B52',
          700: '#125541', // Hover Forest Green
          800: '#0E4132',
          900: '#0A2E24',
        },
        // Secondary Teal Palette
        teal: {
          50: '#F0F9F8',
          100: '#D5EFEB',
          200: '#ABDED8',
          300: '#75C7BE',
          400: '#47ACA2',
          500: '#238A83', // Secondary Teal
          600: '#238A83',
          700: '#1B6E68',
          800: '#175753',
          900: '#144542',
        },
        // Brand Semantic Tokens
        brand: {
          forest: '#176B52',
          forestHover: '#125541',
          teal: '#238A83',
          mint: '#F2F8F5',
          surface: '#F7F9F8',
          card: '#FFFFFF',
          text: '#172B26',
          muted: '#64756E',
          border: '#DFE8E2',
          success: '#23845D',
          warning: '#B7791F',
          error: '#C44545',
          info: '#3675B5',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
