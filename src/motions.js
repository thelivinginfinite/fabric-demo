function athlete(x, y, torso, arms, legs) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26" width="26" height="26" aria-hidden="true">
    <g fill="currentColor" stroke="none">
      <circle cx="${x}" cy="${y}" r="2.3"/>
      <path d="${torso}"/>
    </g>
    <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
      <path d="${arms}" stroke-width="2.35"/>
      <path d="${legs}" stroke-width="3.1"/>
    </g>
  </svg>`
}

export const motionIcons = {
  stand: athlete(
    13,
    3.5,
    'M9.7 8Q13 5.7 16.3 8L15 14.6H11Z',
    'M7.1 15.3L8.3 9.4Q8.7 7.9 11.1 7.9H14.9Q17.3 7.9 17.7 9.4L18.9 15.3',
    'M9.3 23.2L11.9 14.2H14.1L16.7 23.2',
  ),
  walk: athlete(
    14.7,
    3.5,
    'M11.8 7.8Q14.3 5.7 16.2 8L13.7 15.1L10.4 14.1Z',
    'M5.8 14.7L7 10.4L12.9 8M15.3 8.3L17.5 12.1L21.4 13.6',
    'M4.8 23.2L9.5 19.7L11.8 14.1L16 17.7L19.2 23.2',
  ),
  run: athlete(
    17.5,
    4.3,
    'M13 7.3Q16.5 6.2 17.3 9L12.3 15.2L9.3 13.9Z',
    'M3.8 11.1L7.5 7.2L14.3 8.2M15.7 9L18.5 12.7L23.3 9.3',
    'M2.4 17.5L7.9 18.8L10.8 14.1L16.5 16.8L13.8 23.2',
  ),
  jump: athlete(
    13,
    5.4,
    'M9.8 9Q13 7.1 16.2 9L15 15H11Z',
    'M3.1 2.5L6.6 7.1L11.3 9.5H14.7L19.4 7.1L22.9 2.5',
    'M4.4 22.9L11.9 14.6H14.1L21.6 22.9',
  ),
  crouch: athlete(
    14.8,
    4.8,
    'M10.7 8.4Q13.8 7.3 14.8 10L9.4 17.4L6.2 15.6Z',
    'M12.6 9.2H23.6',
    'M7.5 16.2H16.3L13.2 23.2H16.8',
  ),
  swing: `<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M9 14 19 4l4-1-1 4-10 10M6 11l9 9M10 16l-6 6M3 20l3 3"/></svg>`,
}
