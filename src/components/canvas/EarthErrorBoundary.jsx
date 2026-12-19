import React, { Component } from "react";

class EarthErrorBoundary extends Component {
  state = { hasError: false, error: null, errorInfo: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error("Earth canvas error boundary caught:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="relative h-[320px] md:h-[420px] lg:h-[460px] xl:h-[550px] flex items-center justify-center bg-[#100d25] border border-white/[0.035] rounded-3xl"
        >
          <span className="text-secondary text-sm">3D model unavailable</span>
        </div>
      );
    }
    return this.props.children;
  }
}

export default EarthErrorBoundary;
