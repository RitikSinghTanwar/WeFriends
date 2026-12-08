# Compatibility Card Structure

## Visual Layout

```
┌─────────────────────────────────────────────┐
│ 🔵 Gradient Background (Blue/Purple/Orange) │
│                                             │
│  👤 Avatar    Name, 24                   ↗  │
│               Profession/Location           │
│                                             │
│  You both enjoy movies, good food, and      │
│  relaxed hangouts, making connecting easy.  │
│                                             │
│  ⭕ 87%        🎬 🍕 ☕                      │
│  Compatible                                 │
│                                             │
└─────────────────────────────────────────────┘
```

## Component Breakdown

### Header Section
- **Avatar** (left) - 56x56px with white ring
- **Name & Age** - Bold 18px
- **Profession/Location** - 12px opacity 90%
- **Arrow Button** (right) - White circle with ↗ icon

### Body Section
- **Explanation Text** - 14px, 2 lines max
- Personalized message explaining compatibility

### Footer Section (Left)
- **Circular Progress**
  - 80x80px SVG circle
  - White track (20% opacity)
  - White progress stroke
  - Percentage in center (28px bold)
  - "Compatible" label below

### Footer Section (Right)
- **Interest Icons** - 3 icons max
- 40x40px rounded squares
- White background (25% opacity)
- Icons: 🎬 🍕 ☕ 📚 💪 🎵 etc.

## Color Gradients

```typescript
const GRADIENT_VARIANTS = [
  "from-[#5B8DEF] to-[#4A7EDB]", // Blue
  "from-[#8B7EF8] to-[#7569E6]", // Purple
  "from-[#EC8C69] to-[#E67856]", // Orange
  "from-[#5ECFB1] to-[#4EBF9F]", // Teal
  "from-[#F67280] to-[#E85E6B]", // Pink
];
```

## Interaction States

### Default
- Shadow: `shadow-lg`
- Scale: `1`

### Hover
- Shadow: `shadow-xl`
- Scale: `1.02`
- Arrow button scales: `1.1`

### Active (Pressed)
- Scale: `0.98`

## Compatibility Score Ranges

- **85-98%** - Excellent match (green accent)
- **70-84%** - Great match (blue accent)
- **55-69%** - Good match (purple accent)
- **45-54%** - Moderate match (orange accent)

## Personalized Messages Examples

1. **High Interest Overlap:**
   "You both enjoy movies, good food, and relaxed hangouts, making connecting easy."

2. **Activity Match:**
   "You both value fitness, healthy routines, and personal growth, a strong foundation for connection."

3. **Conversation Style:**
   "You both enjoy thoughtful conversations and quiet evenings, a blend that naturally deepens connection."

4. **Proximity + Interest:**
   "You both love coffee and are very close by, perfect for spontaneous meetups."

## Scrolling Behavior

- Container: Full height with vertical overflow
- Cards: Stacked vertically with 16px gap
- Smooth scrolling enabled
- Bottom padding: 80px (for bottom nav clearance)

## Responsive Design

### Mobile (< 640px)
- Max width: 448px (28rem)
- Padding: 16px
- Card spacing: 16px

### Desktop (≥ 640px)
- Same layout (cards don't exceed max-width)
- Centered alignment

## Accessibility

- ✅ Semantic HTML (Link wrapper)
- ✅ ARIA labels on arrow button
- ✅ Keyboard navigable
- ✅ Touch-friendly tap targets (min 44x44px)
- ✅ High contrast text (white on gradients)
