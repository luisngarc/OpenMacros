export function MealCameraFilter() {
  return (
    <svg className="camera-filter-bank" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id="meal-camera" colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
          <feColorMatrix
            in="SourceGraphic"
            result="exposure"
            type="matrix"
            values="
            .81 .16 .03 0 .025
            .10 .85 .05 0 .006
            .09 .20 .69 0 .008
              0   0   0 1 0"
          />
          <feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves={1} seed={17} result="noise" />
          <feColorMatrix
            in="noise"
            result="grain"
            type="matrix"
            values="
            1.8 0 0 0 -.4
            1.8 0 0 0 -.4
            1.8 0 0 0 -.4
              0 0 0 0 1"
          />
          <feComposite in="exposure" in2="grain" operator="arithmetic" k2=".97" k3=".12" k4="-.045" />
          {/* Six levels per channel give the camera a fixed palette of 216 warm tones. */}
          <feComponentTransfer>
            <feFuncR type="discrete" tableValues=".075 .255 .445 .615 .795 .975" />
            <feFuncG type="discrete" tableValues=".085 .235 .405 .565 .725 .915" />
            <feFuncB type="discrete" tableValues=".105 .235 .365 .505 .650 .815" />
          </feComponentTransfer>
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
      </defs>
    </svg>
  )
}
