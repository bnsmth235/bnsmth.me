import React from "react";
import "../../index.css"; // Import the global CSS file
import "./About.css"; // Import the CSS file for About page
import Card from "../Misc/Card"; // Import the reusable Card component
import workcard from "../../assets/work-card.png"; // Import the image for the work card
import musiccard from "../../assets/music-card.png"; // Import the image for the music card
import outdoorscard from "../../assets/outdoors-card.png"; // Import the image for the outdoors card
import photographycard from "../../assets/photography-card.webp";

const About: React.FC = () => {
  return (
    <div className="about-section p-4 md:p-8 text-white w-full h-full flex items-center justify-center">
      <div className="content-container text-center max-w-screen-xl mx-auto">
        <div className="w-full mx-auto">
          <h2 className="text-3xl md:text-6xl font-bold mb-4 urbanist-bold">About <span className="text-[#69aadf]">Me</span></h2>
          <p className="text-base md:text-lg mb-4 urbanist-light">
            I'm a Software Engineer with experience in C#, Python, Django, and Java, specializing in web development, GUIs, OS and concurrency, and machine learning. I’ve led impactful projects, including developing a machine learning service for Conservice to automate data collection and improve efficiency.
            <br/><br/>
            Outside of tech, I love traveling, exploring art, and taking photos of the places I visit. I’m a lifelong drummer, and growing up in Utah got me into canyoneering, hiking, backpacking, and mountain biking. I’ve also served as a 4-H State Ambassador, spent two years on a mission in Washington, D.C., and spent four months as a head teacher in Nicaragua.
          </p>
          <span className="cards-hint">Swipe to browse</span>
          <ul className="cards-container nunito-sans-medium" aria-label="Interests">
            <Card 
              frontImage={workcard} 
              title="Work" 
              backText="Specializing in web development, GUIs, OS and concurrency, and machine learning. Led impactful projects, including developing a machine learning service for Conservice."
            />
            <Card 
              frontImage={musiccard} 
              title="Music" 
              backText="A lifelong drummer, I enjoy creating and performing music in my free time."
            />
            <Card 
              frontImage={outdoorscard} 
              title="Outdoors" 
              backText="Outdoor enthusiast, spending free time canyoneering, hiking, backpacking, and mountain biking."
            />
            <Card
              frontImage={photographycard}
              title="Photography"
              backText="Amateur photographer, capturing the beauty of the places I visit and the moments I experience."
              backLink={{ href: "/photography/", label: "View the gallery" }}
            />
          </ul>
        </div>
      </div>
    </div>
  );
};

export default About;
