"use client";

import React from "react";

const VideoSection = () => {
  return (
    <section className="relative z-10 -mt-8 flex w-full flex-col items-center rounded-b-[2rem] rounded-t-[2rem] bg-white py-8 shadow-md sm:-mt-12 sm:rounded-b-[3rem] sm:rounded-t-[3rem] sm:py-12 lg:-mt-16 lg:rounded-t-none">
      <div className="w-full px-4 sm:px-6">
        <h2 className="mb-4 mt-2 text-center text-2xl font-bold text-gray-800 sm:mb-6 sm:mt-6 sm:text-3xl">
          Unmasking Insulin Resistance
        </h2>
        <div className="mx-auto max-w-4xl rounded-xl bg-black p-2 shadow-md sm:rounded-2xl sm:p-4 lg:p-6">
          <video
            className="w-full rounded-lg shadow-lg"
            controls
            autoPlay
            muted
            loop
            playsInline
          >
            <source src="/videoplayback.mp4" type="video/mp4" />
            Your browser does not support the video tag.
          </video>
        </div>
      </div>
    </section>
  );
};

export default VideoSection;
