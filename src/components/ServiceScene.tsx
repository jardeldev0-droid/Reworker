import type { Pro } from "../services/demoDirectory";

// Ilustrações internas. A paleta, a mobília e a vista dependem do trabalho.
export function ServiceScene({ p, index }: { p: Pro; index: number }) {
  const group = p.i % 12;
  const hue = (p.i * 37 + index * 93) % 360;
  const paint = "hsl(" + hue + " 41% 68%)",
    ink = "hsl(" + hue + " 43% 28%)";
  const wood = "#bd8057",
    cream = "#fff6dc";
  const windowX = index === 1 ? 200 : 24;
  return (
    <svg
      role="img"
      aria-label={p.services[index].name}
      viewBox="0 0 320 180"
      className="scene"
    >
      <rect width="320" height="180" fill={paint} />
      <path d="M0 143H320V180H0" fill="#e5be96" />
      <path d="M0 141H320" stroke={cream} strokeWidth="7" />
      <g transform={"translate(" + windowX + " 24)"}>
        <rect width="81" height="82" fill="#c8edff" />
        <circle cx="58" cy="24" r="13" fill="#ffdf8b" />
        <path d="M0 55L23 39L50 62L81 48V82H0" fill="#70ab93" />
        <path
          d="M0 0H81V82H0ZM40 0V82M0 41H81"
          stroke={cream}
          strokeWidth="5"
          fill="none"
        />
      </g>
      <path
        d={"M" + windowX + " 110h82l70 70H" + (windowX + 64) + "Z"}
        fill="#fff9df"
        opacity=".23"
      />
      <ellipse cx="165" cy="159" rx="99" ry="13" fill={ink} opacity=".27" />
      <g transform={index === 1 ? "translate(320 0) scale(-1 1)" : undefined}>
        {[0, 1, 3, 9, 11].includes(group) && (
          <>
            <rect x="130" y="90" width="144" height="59" rx="14" fill={ink} />
            <rect x="133" y="119" width="138" height="26" rx="7" fill={cream} />
            {[118, 259].map((x) => (
              <rect
                key={x}
                x={x}
                y="110"
                width="26"
                height="45"
                rx="8"
                fill={ink}
              />
            ))}
            <path
              d="M150 112l5-23 30 5-5 23zm69 3-4-24 26-5 6 25z"
              fill="#f7b453"
            />
            {group === 9 ? (
              <>
                <rect
                  x="154"
                  y="20"
                  width="110"
                  height="34"
                  rx="6"
                  fill="#fff"
                />
                <path d="M165 46h89" stroke={ink} strokeWidth="5" />
              </>
            ) : (
              <>
                <rect x="175" y="23" width="65" height="45" fill={cream} />
                <path d="M180 63l25-26 12 13 8-6 11 19z" fill={ink} />
                <circle cx="222" cy="35" r="6" fill="#eb8c55" />
              </>
            )}
          </>
        )}
        {[4, 5, 8, 10].includes(group) && (
          <>
            <rect x="146" y="14" width="129" height="140" rx="2" fill={ink} />
            {[151, 212].map((x) => (
              <g key={x}>
                <rect x={x} y="19" width="58" height="130" fill={wood} />
                <rect
                  x={x + 6}
                  y="24"
                  width="46"
                  height="114"
                  stroke="#eab686"
                  fill="none"
                />
                <circle cx={x === 151 ? 200 : 220} cy="89" r="3" fill={cream} />
              </g>
            ))}
          </>
        )}
        {group === 2 && (
          <>
            <path
              d="M210 90V66Q210 49 225 49T240 68"
              fill="none"
              stroke={ink}
              strokeWidth="6"
            />
            <rect x="138" y="95" width="135" height="58" fill={wood} />
            <path d="M133 89H280V99H133Z" fill={cream} />
            <ellipse cx="210" cy="89" rx="38" ry="8" fill="#e5eff1" />
          </>
        )}
        {group === 6 && (
          <>
            <path
              d="M134 158V105H273V158M201 106V77"
              fill="none"
              stroke={ink}
              strokeWidth="10"
            />
            <rect x="151" y="29" width="102" height="60" rx="5" fill={ink} />
            <rect x="157" y="35" width="90" height="47" fill="#9edaeb" />
            <path
              d="M167 49H210M167 58H231M167 68H190"
              stroke="white"
              strokeWidth="4"
            />
          </>
        )}
        {(group === 1 || index === 2) && (
          <>
            <path d="M118 0V33" stroke={ink} strokeWidth="3" />
            <circle cx="118" cy="43" r="10" fill="#ffde85" />
            <path d="M98 43L110 24H126L138 43Z" fill={ink} />
          </>
        )}
        {(group === 7 ? [46, 136, 208, 274] : [48]).map((x, i) => (
          <g
            key={x}
            transform={"translate(" + x + " " + (151 - (i % 2) * 8) + ")"}
          >
            <path
              d="M0-19Q-35-42-20-57Q4-53 0-19M0-22Q-7-69 10-80Q23-54 0-22M0-23Q8-60 29-54Q31-32 0-23"
              fill={i % 2 ? "#428364" : "#245f54"}
            />
            <path d="M-18-27H18L13 0H-13Z" fill={i % 2 ? cream : "#d47145"} />
          </g>
        ))}
      </g>
    </svg>
  );
}
