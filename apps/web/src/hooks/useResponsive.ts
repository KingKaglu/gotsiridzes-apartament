import React from 'react';

export type ViewportCategory =
  | 'mobile_small'
  | 'mobile_large'
  | 'tablet'
  | 'laptop'
  | 'desktop_wide';

function readWindowState() {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 800,
      category: 'laptop' as ViewportCategory,
      isPortrait: false,
    };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const isPortrait = height > width;

  let category: ViewportCategory = 'desktop_wide';
  if (width < 420) {
    category = 'mobile_small';
  } else if (width < 768) {
    category = 'mobile_large';
  } else if (width < 1024) {
    category = 'tablet';
  } else if (width < 1400) {
    category = 'laptop';
  }

  return { width, height, category, isPortrait };
}

export function useResponsive() {
  const [state, setState] = React.useState(readWindowState);

  React.useEffect(() => {
    const onResize = () => setState(readWindowState());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  return {
    ...state,
    isMobile: state.category === 'mobile_small' || state.category === 'mobile_large',
    isTablet: state.category === 'tablet',
    isDesktop: state.category === 'laptop' || state.category === 'desktop_wide',
  };
}

