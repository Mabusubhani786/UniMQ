import Image from "next/image"
import darkMark from "@/public/assets/Logo/Dark/unimq_the_flow_short_logo/screen.png"
import darkWordmark from "@/public/assets/Logo/Dark/unimq_the_flow_dark/screen.png"
import lightMark from "@/public/assets/Logo/Light/unimq_the_flow_light_short_logo/screen.png"
import lightWordmark from "@/public/assets/Logo/Light/unimq_the_flow_light_horizontal/screen.png"

export function BrandLogo() {
  return (
    <span className="block h-9 w-[108px] shrink-0 [@media(max-width:599px)]:size-[30px]">
      <picture className="dark:hidden">
        <source
          media="(max-width: 599px)"
          srcSet={lightMark.src}
          width={30}
          height={30}
        />
        <Image
          src={lightWordmark}
          alt="UniMQ"
          width={108}
          height={36}
          unoptimized
        />
      </picture>
      <picture className="hidden dark:block">
        <source
          media="(max-width: 599px)"
          srcSet={darkMark.src}
          width={30}
          height={30}
        />
        <Image
          src={darkWordmark}
          alt="UniMQ"
          width={108}
          height={36}
          unoptimized
        />
      </picture>
    </span>
  )
}
