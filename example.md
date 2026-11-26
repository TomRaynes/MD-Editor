# Example document

Some **bold**, some *italic*, a [link](https://mermaid.js.org) and `inline code`.

- item one
- item two

| Column | Value |
| ------ | ----- |
| a      | 1     |

## Class diagram

```mermaid
classDiagram
    class Animal {
        +String name
        +int age
        +makeSound() void
    }
    class Dog {
        +fetch() void
    }
    class Cat {
        -bool indoor
        +purr() void
    }
    Animal <|-- Dog
    Animal <|-- Cat
    Dog "1" --> "*" Toy : owns
```
