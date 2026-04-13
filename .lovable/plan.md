

# Dashboard Charts UI & Hover Optimization

## Overview
Enhance the Tasks and Chat Usage analytics tabs with premium visuals, proper themed tooltips, better hover interactions, and consistent brand colors.

## Changes (single file: `src/pages/DashboardPage.tsx`)

### 1. Custom Tooltip Component
- Replace the inline `tooltipStyle` object with a custom React tooltip component for all charts
- Glass-morphism background with backdrop blur, themed border, colored dot indicators per data series
- Rounded corners, subtle shadow, proper padding and typography

### 2. Tasks Tab Enhancements

**Pie Chart (Tasks by Status):**
- Add inner radius to create a donut chart (more modern)
- Add `activeShape` with enlarged radius + stroke on hover for premium interaction
- Use semantic colors: green (completed), blue (pending), amber (running), red (failed)
- Add a center label showing total task count
- Add a styled Legend below the chart

**Bar Chart (Created vs Completed):**
- Add gradient fills (`linearGradient` defs) for each bar series instead of flat colors
- Add hover cursor and active bar highlight
- Add Legend with custom styled entries
- Increase bar border-radius for softer look

### 3. Chat Usage Tab Enhancements

**Bar Chart (Messages per day):**
- Add gradient fill (blue-to-purple) matching the brand gradient
- Add active bar state with brighter fill on hover
- Add a subtle area shadow beneath bars using a secondary translucent area
- Add Legend

### 4. Chart Container Cards
- Add `group` class and subtle `hover:border-[hsl(var(--agent-blue)/0.3)]` transition on chart card wrappers
- Add the existing `glowHover` effect to chart cards for consistency

### 5. Color Consistency
- Ensure all chart colors use the `CHART_COLORS` constants derived from the app's CSS custom properties
- Pie chart colors mapped semantically to task statuses (not just index-based)

## Technical Details

- Custom tooltip: a React functional component receiving Recharts' `TooltipProps`, rendering a themed `div` with `backdrop-blur-xl` and per-entry colored dots
- Donut chart: set `innerRadius={isMobile ? 35 : 50}` on the Pie component
- Gradient bar fills: define `<linearGradient>` in `<defs>` block, reference via `fill="url(#gradientId)"`
- Active pie shape: use Recharts' `activeShape` prop with a render function that draws a larger sector with stroke
- All hover transitions use CSS `transition-colors duration-200`

