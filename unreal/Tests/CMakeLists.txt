# Pruebas de la simulación C++ sin Unreal.
cmake_minimum_required(VERSION 3.16)
project(GalacticInvasionTests CXX)

if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release)
endif()

file(GLOB SIM_SOURCES ${CMAKE_CURRENT_SOURCE_DIR}/../Source/GalacticInvasion/Sim/*.cpp)
add_executable(gi_tests gi_tests.cpp ${SIM_SOURCES})
target_compile_features(gi_tests PRIVATE cxx_std_20)
if(MSVC)
  target_compile_options(gi_tests PRIVATE /W4 /utf-8)
else()
  # Sin fusionar multiplicación y suma: así los números coinciden con los de JavaScript.
  target_compile_options(gi_tests PRIVATE -Wall -Wextra -Wshadow -ffp-contract=off)
endif()
# Ruta fija del ejecutable, también con Visual Studio.
set_target_properties(gi_tests PROPERTIES RUNTIME_OUTPUT_DIRECTORY $<1:${CMAKE_CURRENT_BINARY_DIR}>)

enable_testing()
add_test(NAME reglas COMMAND gi_tests)
