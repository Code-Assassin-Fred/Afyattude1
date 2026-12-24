"use client";

import React from "react";

const VideoSection = () => {
  return (
    <section className="relative z-10 -mt-16 w-full py-12 flex flex-col items-center bg-white rounded-t-[3rem] lg:rounded-t-none rounded-b-[3rem] shadow-md">
      <div className="w-full px-4">
        <h2 className="text-3xl font-bold text-center text-gray-800 mb-6 mt-6">
          Unmasking Insulin Resistance
        </h2>
        <div className="bg-black p-6 rounded-2xl shadow-md max-w-4xl mx-auto">
          <video
            className="w-full rounded-lg shadow-lg"
            controls
            autoPlay
            muted
            loop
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
