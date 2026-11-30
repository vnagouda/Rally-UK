// Rally UI icons: 24 px grid, 2 px rounded stroke. Generated from assets/icons-ui/stroke.
import React from 'react';
import { Platform } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

type El = [string, Record<string, string>];

const ICONS = {
  "tab-home": [
    [
      "path",
      {
        "d": "M3 10.5 12 3l9 7.5"
      }
    ],
    [
      "path",
      {
        "d": "M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"
      }
    ]
  ],
  "tab-search": [
    [
      "circle",
      {
        "cx": "11",
        "cy": "11",
        "r": "7"
      }
    ],
    [
      "path",
      {
        "d": "M20 20l-3.9-3.9"
      }
    ]
  ],
  "tab-games": [
    [
      "circle",
      {
        "cx": "9",
        "cy": "8",
        "r": "3.5"
      }
    ],
    [
      "path",
      {
        "d": "M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"
      }
    ],
    [
      "path",
      {
        "d": "M16 4.6a3.5 3.5 0 0 1 0 6.8"
      }
    ],
    [
      "path",
      {
        "d": "M18 14.3c2.2.8 3.5 2.8 3.5 5.7"
      }
    ]
  ],
  "tab-bookings": [
    [
      "rect",
      {
        "x": "3",
        "y": "5",
        "width": "18",
        "height": "16",
        "rx": "3"
      }
    ],
    [
      "path",
      {
        "d": "M3 10h18"
      }
    ],
    [
      "path",
      {
        "d": "M8 3v4"
      }
    ],
    [
      "path",
      {
        "d": "M16 3v4"
      }
    ],
    [
      "path",
      {
        "d": "M9 15.5l2 2 4-4"
      }
    ]
  ],
  "tab-profile": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "8",
        "r": "4"
      }
    ],
    [
      "path",
      {
        "d": "M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"
      }
    ]
  ],
  "court": [
    [
      "rect",
      {
        "x": "3",
        "y": "5",
        "width": "18",
        "height": "14",
        "rx": "2"
      }
    ],
    [
      "path",
      {
        "d": "M12 5v14"
      }
    ],
    [
      "path",
      {
        "d": "M7.5 5v14"
      }
    ],
    [
      "path",
      {
        "d": "M16.5 5v14"
      }
    ],
    [
      "path",
      {
        "d": "M3 12h4.5"
      }
    ],
    [
      "path",
      {
        "d": "M16.5 12H21"
      }
    ]
  ],
  "shuttlecock": [
    [
      "path",
      {
        "d": "M9.6 16.6 6 5.5c1.6-1.3 3.7-2 6-2s4.4.7 6 2l-3.6 11.1"
      }
    ],
    [
      "path",
      {
        "d": "M12 3.5v12.5"
      }
    ],
    [
      "path",
      {
        "d": "M7.4 10c3 .9 6.2.9 9.2 0"
      }
    ],
    [
      "circle",
      {
        "cx": "12",
        "cy": "18.5",
        "r": "2.5"
      }
    ]
  ],
  "racket": [
    [
      "ellipse",
      {
        "cx": "14.5",
        "cy": "8.5",
        "rx": "5",
        "ry": "6.5",
        "transform": "rotate(40 14.5 8.5)"
      }
    ],
    [
      "path",
      {
        "d": "M10.6 13.2 3.5 21"
      }
    ],
    [
      "path",
      {
        "d": "M13.2 3.2v10.6M16 2.4v12.2M10.2 6.8h8.6M9.8 10.2h9.4",
        "strokeWidth": "1.1",
        "transform": "rotate(40 14.5 8.5)"
      }
    ]
  ],
  "clock": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "9"
      }
    ],
    [
      "path",
      {
        "d": "M12 7v5l3 2"
      }
    ]
  ],
  "location-pin": [
    [
      "path",
      {
        "d": "M12 21.5s7-6.2 7-11.5a7 7 0 1 0-14 0c0 5.3 7 11.5 7 11.5z"
      }
    ],
    [
      "circle",
      {
        "cx": "12",
        "cy": "10",
        "r": "2.5"
      }
    ]
  ],
  "filter": [
    [
      "path",
      {
        "d": "M4 6h16"
      }
    ],
    [
      "path",
      {
        "d": "M7 12h10"
      }
    ],
    [
      "path",
      {
        "d": "M10 18h4"
      }
    ]
  ],
  "share": [
    [
      "path",
      {
        "d": "M12 15V3"
      }
    ],
    [
      "path",
      {
        "d": "M8 7l4-4 4 4"
      }
    ],
    [
      "path",
      {
        "d": "M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"
      }
    ]
  ],
  "calendar": [
    [
      "rect",
      {
        "x": "3",
        "y": "5",
        "width": "18",
        "height": "16",
        "rx": "3"
      }
    ],
    [
      "path",
      {
        "d": "M3 10h18"
      }
    ],
    [
      "path",
      {
        "d": "M8 3v4"
      }
    ],
    [
      "path",
      {
        "d": "M16 3v4"
      }
    ]
  ],
  "wallet": [
    [
      "path",
      {
        "d": "M3 7.5A2.5 2.5 0 0 1 5.5 5H17a2 2 0 0 1 2 2v1"
      }
    ],
    [
      "path",
      {
        "d": "M3 7.5v10A2.5 2.5 0 0 0 5.5 20H19a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2H5.5A2.5 2.5 0 0 1 3 7.5"
      }
    ],
    [
      "path",
      {
        "d": "M16.5 14h.01"
      }
    ]
  ],
  "bell": [
    [
      "path",
      {
        "d": "M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z"
      }
    ],
    [
      "path",
      {
        "d": "M10 21.5h4"
      }
    ]
  ],
  "star": [
    [
      "path",
      {
        "d": "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"
      }
    ]
  ],
  "chat": [
    [
      "path",
      {
        "d": "M4 4.5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z"
      }
    ]
  ],
  "check": [
    [
      "path",
      {
        "d": "M5 12.5l4.5 4.5L19 7.5"
      }
    ]
  ],
  "close": [
    [
      "path",
      {
        "d": "M6 6l12 12"
      }
    ],
    [
      "path",
      {
        "d": "M18 6 6 18"
      }
    ]
  ],
  "chevron-left": [
    [
      "path",
      {
        "d": "M15 5l-7 7 7 7"
      }
    ]
  ],
  "chevron-right": [
    [
      "path",
      {
        "d": "M9 5l7 7-7 7"
      }
    ]
  ],
  "chevron-up": [
    [
      "path",
      {
        "d": "M5 15l7-7 7 7"
      }
    ]
  ],
  "chevron-down": [
    [
      "path",
      {
        "d": "M5 9l7 7 7-7"
      }
    ]
  ],
  "info": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "9"
      }
    ],
    [
      "path",
      {
        "d": "M12 11v5.5"
      }
    ],
    [
      "path",
      {
        "d": "M12 7.6h.01"
      }
    ]
  ],
  "warning": [
    [
      "path",
      {
        "d": "M12 3.5l9.5 16.5h-19z"
      }
    ],
    [
      "path",
      {
        "d": "M12 10v4.5"
      }
    ],
    [
      "path",
      {
        "d": "M12 17.2h.01"
      }
    ]
  ]
} as const satisfies Record<string, readonly (readonly [string, Record<string, string>])[]>;

export type IconName = keyof typeof ICONS;
export const iconNames = Object.keys(ICONS) as IconName[];

export type IconProps = { name: IconName; size?: number; color?: string; strokeWidth?: number; accessibilityLabel?: string };

export function Icon({ name, size = 24, color = '#18181B', strokeWidth = 2, accessibilityLabel }: IconProps) {
  const els = ICONS[name] as unknown as El[];
  return (
    <Svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      {...(Platform.OS === 'web'
        ? (accessibilityLabel ? { 'aria-label': accessibilityLabel } : { 'aria-hidden': true })
        : { accessible: accessibilityLabel !== undefined, accessibilityLabel })}
    >
      {els.map(([tag, attrs], i) => {
        if (tag === 'circle') {
          return <Circle key={i} {...attrs} />;
        }
        if (tag === 'rect') {
          return <Rect key={i} {...attrs} />;
        }
        if (tag === 'ellipse') {
          return <Ellipse key={i} {...attrs} />;
        }
        return <Path key={i} {...attrs} />;
      })}
    </Svg>
  );
}

export default Icon;
