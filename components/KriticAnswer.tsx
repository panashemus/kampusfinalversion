'use client';
import Markdown from 'react-markdown';
import gfm from 'remark-gfm';
import math from 'remark-math';
import katex from 'rehype-katex';
import 'katex/dist/katex.min.css';

export default function KriticAnswer({text}:{text:string}) {
  return <div className="space-y-2 text-sm leading-relaxed min-w-0 overflow-x-auto [&_strong]:text-pine [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 [&_th]:p-2 [&_td]:p-2 [&_td]:border [&_th]:border [&_h2]:font-bold [&_h3]:font-bold [&_pre]:overflow-x-auto">
    <Markdown skipHtml remarkPlugins={[gfm,math]} rehypePlugins={[[katex,{trust:false,maxExpand:250,maxSize:10}]]}
      components={{img:()=>null,a:({href,children})=>href && /^https?:\/\//i.test(href)?<a className="underline" href={href} target="_blank" rel="noopener noreferrer">{children}</a>:<>{children}</>}}>
      {text}
    </Markdown>
  </div>;
}
