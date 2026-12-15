import React, { useId } from 'react';
import { motion } from 'motion/react';

export interface SaanbiLogoProps {
  className?: string;
  /**
   * Optional animated blade opening angle in degrees.
   * 0 = resting iconic S-scissors mark.
   * Positive values (e.g. 14..22) open the scissor blades around the center pivot.
   */
  bladeAngle?: number;
  /**
   * When true, plays a continuous mechanical snipping keyframe cycle on both blades.
   */
  isSnipping?: boolean;
  /**
   * Optional explicit color override (defaults to currentColor for seamless Dark/Light theme adaptation).
   */
  color?: string;
  ariaHidden?: boolean;
}

/**
 * Custom SAANBI Monogram:
 * Adapted directly from the minimalist bold geometric scissors emblem into an unmistakable
 * letter "S" flowing seamlessly into crossed precision barber shear blades with a center pivot screw.
 *
 * Pivot center is precisely (50, 50) in a 100x100 viewBox so both rigid blade assemblies
 * rotate naturally like real shears during the opening snip animation.
 */
export const SaanbiLogo: React.FC<SaanbiLogoProps> = ({
  className = 'h-9 w-9',
  bladeAngle = 0,
  isSnipping = false,
  color = 'currentColor',
  ariaHidden = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const underMaskId = `saanbi-under-mask-${uid}`;
  const pivotMaskId = `saanbi-pivot-mask-${uid}`;

  // Assembly 1 (Underneath): Bold circular top arch of "S" (open cleanly on upper-right)
  // flowing smoothly down-right at 45° through pivot (50,50) into the lower scissor blade.
  const topSAndLowerBladePath =
    'M 46.8 20.4 C 41.2 11.4 26.2 11.6 20.6 20.8 C 15.6 29.0 18.8 39.2 28.4 43.4 L 50.0 50.0 L 75.5 75.5';

  // Assembly 2 (Over top): Bold circular bottom belly of "S" (open cleanly on bottom-left)
  // sweeping up-right at -45° OVER the pivot (50,50) into the upper scissor blade.
  const bottomSAndUpperBladePath =
    'M 19.8 79.4 C 26.0 88.6 41.2 88.4 47.0 79.0 C 51.4 71.8 49.6 62.6 46.6 55.0 C 45.8 52.8 47.4 51.4 50.0 50.0 L 75.5 24.5';

  // Mathematically collinear 4-point horizontal-bevel blade tips (exact for strokeWidth=13.2 at 45deg, zero step/seam)
  const lowerBladeTipPolygon = '70.48,79.82 79.82,70.48 89.51,80.17 70.83,80.17';
  const upperBladeTipPolygon = '70.48,20.18 79.82,29.52 89.51,19.83 70.83,19.83';

  const snipLowerAnimate = isSnipping
    ? { rotate: [18, -6, 20, -6, 18, -5, 0] }
    : { rotate: bladeAngle };

  const snipUpperAnimate = isSnipping
    ? { rotate: [-18, 6, -20, 6, -18, 5, 0] }
    : { rotate: -bladeAngle };

  const snipTransition = isSnipping
    ? {
        duration: 1.12,
        times: [0, 0.16, 0.34, 0.52, 0.68, 0.85, 1],
        ease: 'easeInOut' as const,
      }
    : {
        type: 'spring' as const,
        stiffness: 260,
        damping: 22,
      };

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={ariaHidden}
      className={className}
      style={{ color }}
    >
      <defs>
        {/* Mask for Assembly 1: carves the signature bold negative-space crossover gap */}
        <mask id={underMaskId}>
          <rect x="0" y="0" width="100" height="100" fill="white" />
          <motion.g
            style={{ transformOrigin: '50px 50px' }}
            animate={snipUpperAnimate}
            transition={snipTransition}
          >
            <path
              d={bottomSAndUpperBladePath}
              stroke="black"
              strokeWidth="19.2"
              strokeLinecap="butt"
              strokeLinejoin="round"
            />
          </motion.g>
        </mask>

        {/* Mask for Assembly 2: punches the crisp transparent circular pivot screw dot */}
        <mask id={pivotMaskId}>
          <rect x="0" y="0" width="100" height="100" fill="white" />
          <circle cx="50" cy="50" r="3.2" fill="black" />
        </mask>
      </defs>

      {/* Assembly 1 (Underneath): Top S-Arch + Lower Scissors Blade */}
      <g mask={`url(#${underMaskId})`}>
        <motion.g
          style={{ transformOrigin: '50px 50px' }}
          animate={snipLowerAnimate}
          transition={snipTransition}
        >
          <path
            d={topSAndLowerBladePath}
            stroke="currentColor"
            strokeWidth="13.2"
            strokeLinecap="butt"
            strokeLinejoin="round"
          />
          <polygon points={lowerBladeTipPolygon} fill="currentColor" />
        </motion.g>
      </g>

      {/* Assembly 2 (Over top): Bottom S-Belly + Upper Scissors Blade + Center Pivot Dot */}
      <g mask={`url(#${pivotMaskId})`}>
        <motion.g
          style={{ transformOrigin: '50px 50px' }}
          animate={snipUpperAnimate}
          transition={snipTransition}
        >
          <path
            d={bottomSAndUpperBladePath}
            stroke="currentColor"
            strokeWidth="13.2"
            strokeLinecap="butt"
            strokeLinejoin="round"
          />
          <polygon points={upperBladeTipPolygon} fill="currentColor" />
        </motion.g>
      </g>
    </svg>
  );
};
