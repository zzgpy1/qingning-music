/** 颜色统一走 CSS 变量（RGB 三元组），这样 /opacity 修饰符在任意主题下都正常 */
module.exports = {
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: 'rgb(var(--c-bg) / <alpha-value>)',
          900: 'rgb(var(--c-bg-soft) / <alpha-value>)',
          850: 'rgb(var(--c-bg-soft2) / <alpha-value>)',
          800: 'rgb(var(--c-card) / <alpha-value>)',
          700: 'rgb(var(--c-border) / <alpha-value>)',
          600: 'rgb(var(--c-border-strong) / <alpha-value>)'
        },
        lime: {
          300: 'rgb(var(--c-accent-soft) / <alpha-value>)',
          400: 'rgb(var(--c-accent) / <alpha-value>)',
          500: 'rgb(var(--c-accent-deep) / <alpha-value>)'
        }
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Microsoft YaHei', 'sans-serif']
      }
    }
  },
  plugins: []
}
